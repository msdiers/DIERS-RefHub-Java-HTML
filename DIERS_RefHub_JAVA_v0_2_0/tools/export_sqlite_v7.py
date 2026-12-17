#!/usr/bin/env python3
"""Read-only conversion of a RefHub schema-7 database into a local browser bundle."""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import sqlite3
import sys
import tempfile
from urllib.parse import quote


FORMAT = "diers-refhub-migration-bundle"
VERSION = 1
SCHEMA_VERSION = 7
MAX_BUNDLE_BYTES = 512 * 1024 * 1024
REQUIRED_TABLES = {
    "app_state",
    "references_library",
    "groups_library",
    "attachment_index",
    "smart_groups",
    "combination_groups",
    "evaluation_schemas",
    "clinical_evaluations",
    "clinical_audit",
    "clinical_projects",
    "clinical_consensus",
    "clinical_consensus_history",
    "library_snapshots",
}
SENSITIVE_KEY = re.compile(r"(token|password|credential|secret)", re.I)


class MigrationError(ValueError):
    pass


def sha256_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def connect_read_only(database_path):
    uri = "file:" + quote(database_path.resolve().as_posix(), safe="/:")
    connection = sqlite3.connect(uri + "?mode=ro", uri=True)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA query_only=ON")
    return connection


def _read_tables(connection):
    return {row[0] for row in connection.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    )}


def _json_value(value, context):
    try:
        return json.loads(value)
    except (TypeError, json.JSONDecodeError) as error:
        raise MigrationError(f"Ungültiges JSON in {context}: {error}") from error


def _table_rows(connection, table):
    escaped = table.replace('"', '""')
    return [dict(row) for row in connection.execute(f'SELECT * FROM "{escaped}" ORDER BY rowid')]


def build_bundle(database_path, pdf_directory):
    database_path = Path(database_path).resolve()
    pdf_directory = Path(pdf_directory).resolve() if pdf_directory else None
    if not database_path.is_file():
        raise MigrationError("SQLite-Datei wurde nicht gefunden.")

    before_stat = database_path.stat()
    before_hash = sha256_file(database_path)
    try:
        connection = connect_read_only(database_path)
    except sqlite3.Error as error:
        raise MigrationError(f"SQLite-Datei kann nicht lesend geöffnet werden: {error}") from error

    try:
        integrity = connection.execute("PRAGMA integrity_check").fetchone()[0]
        if integrity != "ok":
            raise MigrationError(f"SQLite-Integritätsprüfung fehlgeschlagen: {integrity}")
        version = connection.execute("PRAGMA user_version").fetchone()[0]
        if version != SCHEMA_VERSION:
            raise MigrationError(f"Erwartet wird Schema 7; gefunden wurde Schema {version}.")
        tables = _read_tables(connection)
        missing = sorted(REQUIRED_TABLES - tables)
        if missing:
            raise MigrationError("Schema 7 ist unvollständig; Tabellen fehlen: " + ", ".join(missing))

        table_data = {table: _table_rows(connection, table) for table in sorted(REQUIRED_TABLES)}
        app_state = {}
        redacted = []
        for row in table_data["app_state"]:
            key = row.get("key")
            if not isinstance(key, str):
                raise MigrationError("app_state enthält einen ungültigen Schlüssel.")
            if SENSITIVE_KEY.search(key):
                redacted.append(key)
            else:
                app_state[key] = row.get("value")
        table_data["app_state"] = [
            row for row in table_data["app_state"]
            if not SENSITIVE_KEY.search(str(row.get("key", "")))
        ]

        references = []
        seen_ids = set()
        seen_sequences = set()
        for row in table_data["references_library"]:
            record = _json_value(row.get("data_json"), f"references_library:{row.get('id')}")
            if not isinstance(record, dict) or record.get("id") != row.get("id"):
                raise MigrationError("Referenz-ID und data_json stimmen nicht überein.")
            if record.get("sequence") != row.get("sequence"):
                raise MigrationError(f"Laufnummer stimmt für Referenz {row.get('id')} nicht überein.")
            if record["id"] in seen_ids or record["sequence"] in seen_sequences:
                raise MigrationError("Doppelte Referenz-ID oder Laufnummer.")
            seen_ids.add(record["id"])
            seen_sequences.add(record["sequence"])
            references.append(record)
        references.sort(key=lambda item: item["sequence"])

        groups = [row["name"] for row in table_data["groups_library"]]
        smart_groups = []
        for row in table_data["smart_groups"]:
            definition = _json_value(row.get("definition"), f"smart_groups:{row.get('id')}")
            smart_groups.append({**definition, "id": row["id"], "name": row["name"]})
        combination_groups = []
        for row in table_data["combination_groups"]:
            definition = _json_value(row.get("definition"), f"combination_groups:{row.get('id')}")
            combination_groups.append({**definition, "id": row["id"], "name": row["name"]})

        group_sets = _json_value(app_state.get("group_sets", "[]"), "app_state.group_sets")
        field_templates = _json_value(app_state.get("custom_field_templates", "[]"),
                                      "app_state.custom_field_templates")
        try:
            next_sequence = int(app_state.get("next_sequence", "1"))
        except (TypeError, ValueError) as error:
            raise MigrationError("Ungültige nächste Laufnummer in app_state.") from error

        attachments = []
        for row in table_data["attachment_index"]:
            filename = row.get("filename")
            if not isinstance(filename, str) or Path(filename).name != filename or filename in (".", ".."):
                raise MigrationError("Anhang enthält einen unsicheren Dateinamen.")
            if pdf_directory is None:
                raise MigrationError("PDF-Verzeichnis erforderlich, da die Datenbank Anhänge referenziert.")
            file_path = (pdf_directory / filename).resolve()
            if file_path.parent != pdf_directory or not file_path.is_file():
                raise MigrationError(f"PDF-Anhang fehlt: {filename}")
            data = file_path.read_bytes()
            if not data.startswith(b"%PDF-"):
                raise MigrationError(f"Anhang ist keine PDF-Datei: {filename}")
            attachments.append({
                "id": row["id"],
                "refId": row["ref_id"],
                "filename": filename,
                "original_filename": row.get("original_filename", ""),
                "createdAt": row.get("created_at", ""),
                "sha256": hashlib.sha256(data).hexdigest(),
                "base64": base64.b64encode(data).decode("ascii"),
            })

        library = {
            "initialized": True,
            "libraryId": app_state.get("word_library_id") or "",
            "refs": references,
            "groups": groups,
            "groupSets": group_sets,
            "fieldTemplates": field_templates,
            "smartGroups": smart_groups,
            "combinationGroups": combination_groups,
            "nextSequence": max([next_sequence, *(item["sequence"] + 1 for item in references)]),
            "legacyTables": table_data,
        }
        bundle = {
            "format": FORMAT,
            "version": VERSION,
            "source": {
                "schema": SCHEMA_VERSION,
                "databaseSha256": before_hash,
                "referenceCount": len(references),
                "attachmentCount": len(attachments),
                "redactedAppStateKeys": redacted,
            },
            "library": library,
            "preferences": [],
            "workspace": [],
            "attachments": attachments,
        }
    except sqlite3.Error as error:
        raise MigrationError(f"SQLite-Lesefehler: {error}") from error
    finally:
        connection.close()

    after_stat = database_path.stat()
    if (before_stat.st_size, before_stat.st_mtime_ns) != (after_stat.st_size, after_stat.st_mtime_ns):
        raise MigrationError("Die Quellbibliothek wurde während der Migration geändert.")
    if sha256_file(database_path) != before_hash:
        raise MigrationError("Prüfsumme der Quellbibliothek änderte sich; Migration abgebrochen.")
    return bundle


def write_bundle(bundle, output_path):
    output_path = Path(output_path).resolve()
    if output_path.exists():
        raise MigrationError("Zieldatei existiert bereits; es wird nichts überschrieben.")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = None
    try:
        with tempfile.NamedTemporaryFile("w", encoding="utf-8", newline="\n",
                                         dir=output_path.parent, delete=False,
                                         suffix=".migration.tmp") as stream:
            temporary_path = Path(stream.name)
            json.dump(bundle, stream, ensure_ascii=False, separators=(",", ":"))
            stream.flush()
            os.fsync(stream.fileno())
        if temporary_path.stat().st_size > MAX_BUNDLE_BYTES:
            raise MigrationError("Migrationsdatei überschreitet 512 MiB.")
        if output_path.exists():
            raise MigrationError("Zieldatei wurde zwischenzeitlich angelegt; nichts überschrieben.")
        os.replace(temporary_path, output_path)
    except BaseException:
        if temporary_path and temporary_path.exists():
            temporary_path.unlink()
        raise


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path, help="Kopie von RefHub_library.sqlite3 (Schema 7)")
    parser.add_argument("--pdf-dir", type=Path, help="Kopie des Ordners RefHub_PDFs")
    parser.add_argument("--output", type=Path, required=True, help="Neue JSON-Migrationsdatei")
    args = parser.parse_args(argv)
    try:
        bundle = build_bundle(args.database, args.pdf_dir)
        write_bundle(bundle, args.output)
    except (MigrationError, OSError) as error:
        print(f"Migration abgebrochen: {error}", file=sys.stderr)
        return 2
    print("Migrationsdatei erstellt (Quellbibliothek lesend geprüft).")
    print(f"Referenzen: {bundle['source']['referenceCount']}")
    print(f"PDF-Anhänge: {bundle['source']['attachmentCount']}")
    print(f"SHA-256: {bundle['source']['databaseSha256']}")
    if bundle["source"]["redactedAppStateKeys"]:
        print("Sensible Schlüssel ausgelassen: " + ", ".join(bundle["source"]["redactedAppStateKeys"]))
    print(f"Ausgabe: {args.output.resolve()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
