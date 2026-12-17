import hashlib
import json
from pathlib import Path
import sqlite3
import tempfile
import unittest

from tools.export_sqlite_v7 import MigrationError, build_bundle, write_bundle


TABLES = {
    "app_state": "CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    "references_library": "CREATE TABLE references_library (id TEXT PRIMARY KEY, sequence INTEGER NOT NULL UNIQUE, title TEXT NOT NULL, doi TEXT, data_json TEXT NOT NULL, changed_at TEXT NOT NULL)",
    "groups_library": "CREATE TABLE groups_library (name TEXT PRIMARY KEY)",
    "attachment_index": "CREATE TABLE attachment_index (id TEXT PRIMARY KEY, ref_id TEXT NOT NULL, filename TEXT NOT NULL UNIQUE, original_filename TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)",
    "smart_groups": "CREATE TABLE smart_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, definition TEXT NOT NULL, changed_at TEXT NOT NULL)",
    "combination_groups": "CREATE TABLE combination_groups (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, definition TEXT NOT NULL, changed_at TEXT NOT NULL)",
    "evaluation_schemas": "CREATE TABLE evaluation_schemas (id TEXT PRIMARY KEY, name TEXT NOT NULL, definition TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, archived_at TEXT)",
    "clinical_evaluations": "CREATE TABLE clinical_evaluations (id TEXT PRIMARY KEY, ref_id TEXT NOT NULL, schema_id TEXT NOT NULL, evaluator TEXT NOT NULL, values_json TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, project_id TEXT NOT NULL DEFAULT '')",
    "clinical_audit": "CREATE TABLE clinical_audit (id TEXT PRIMARY KEY, assessment_id TEXT NOT NULL, action TEXT NOT NULL, snapshot_json TEXT NOT NULL, changed_at TEXT NOT NULL)",
    "clinical_projects": "CREATE TABLE clinical_projects (id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, created_at TEXT NOT NULL)",
    "clinical_consensus": "CREATE TABLE clinical_consensus (id TEXT PRIMARY KEY, project_id TEXT NOT NULL, ref_id TEXT NOT NULL, schema_id TEXT NOT NULL, decision TEXT NOT NULL, rationale TEXT NOT NULL, resolved_by TEXT NOT NULL, assessment_ids TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)",
    "clinical_consensus_history": "CREATE TABLE clinical_consensus_history (id TEXT PRIMARY KEY, consensus_id TEXT NOT NULL, snapshot_json TEXT NOT NULL, changed_at TEXT NOT NULL)",
    "library_snapshots": "CREATE TABLE library_snapshots (id INTEGER PRIMARY KEY, saved_at TEXT NOT NULL, payload TEXT NOT NULL, refs_count INTEGER NOT NULL, groups_count INTEGER NOT NULL)",
}


class MigrationExportTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.database = self.root / "library.sqlite3"
        self.pdf_directory = self.root / "RefHub_PDFs"
        self.pdf_directory.mkdir()
        self.connection = sqlite3.connect(self.database)
        for statement in TABLES.values():
            self.connection.execute(statement)
        self.connection.execute("PRAGMA user_version=7")
        reference = {"id": "ref-1", "sequence": 8, "title": "Local record", "group": ["Studies"]}
        self.connection.execute(
            "INSERT INTO references_library VALUES (?, ?, ?, ?, ?, ?)",
            ("ref-1", 8, "Local record", "", json.dumps(reference), "2026-12-01T10:00:00Z"),
        )
        self.connection.execute("INSERT INTO groups_library VALUES (?)", ("Studies",))
        self.connection.execute("INSERT INTO app_state VALUES (?, ?)", ("next_sequence", "12"))
        self.connection.execute("INSERT INTO app_state VALUES (?, ?)", ("word_library_id", "stable-library-id"))
        self.connection.execute("INSERT INTO app_state VALUES (?, ?)", ("team_token", "must-not-export"))
        data = b"%PDF-1.4\nsample\n"
        (self.pdf_directory / "8-Local-2026.pdf").write_bytes(data)
        self.connection.execute(
            "INSERT INTO attachment_index VALUES (?, ?, ?, ?, ?)",
            ("a" * 32, "ref-1", "8-Local-2026.pdf", "paper.pdf", "2026-12-01T10:00:00Z"),
        )
        self.connection.execute("INSERT INTO clinical_projects VALUES (?, ?, ?, ?)",
                                ("proj-1", "Project", "Description", "2026-12-01"))
        self.connection.commit()
        self.connection.close()

    def tearDown(self):
        self.temporary.cleanup()

    def test_exports_full_library_and_pdf_without_changing_source(self):
        before = hashlib.sha256(self.database.read_bytes()).hexdigest()
        bundle = build_bundle(self.database, self.pdf_directory)
        after = hashlib.sha256(self.database.read_bytes()).hexdigest()
        self.assertEqual(before, after)
        self.assertEqual(bundle["library"]["refs"][0]["sequence"], 8)
        self.assertEqual(bundle["library"]["nextSequence"], 12)
        self.assertEqual(bundle["library"]["libraryId"], "stable-library-id")
        self.assertEqual(bundle["source"]["attachmentCount"], 1)
        self.assertEqual(bundle["source"]["redactedAppStateKeys"], ["team_token"])
        self.assertNotIn("team_token", json.dumps(bundle["library"]["legacyTables"]["app_state"]))
        self.assertEqual(bundle["library"]["legacyTables"]["clinical_projects"][0]["id"], "proj-1")
        self.assertEqual(bundle["attachments"][0]["sha256"], hashlib.sha256(b"%PDF-1.4\nsample\n").hexdigest())

    def test_rejects_non_schema_seven_database(self):
        connection = sqlite3.connect(self.database)
        connection.execute("PRAGMA user_version=6")
        connection.commit()
        connection.close()
        with self.assertRaisesRegex(MigrationError, "Schema 7"):
            build_bundle(self.database, self.pdf_directory)

    def test_missing_pdf_aborts_before_output_is_written(self):
        (self.pdf_directory / "8-Local-2026.pdf").unlink()
        with self.assertRaisesRegex(MigrationError, "PDF-Anhang fehlt"):
            build_bundle(self.database, self.pdf_directory)

    def test_does_not_overwrite_existing_export(self):
        output = self.root / "backup.json"
        output.write_text("keep", encoding="utf-8")
        with self.assertRaisesRegex(MigrationError, "existiert bereits"):
            write_bundle({}, output)
        self.assertEqual(output.read_text(encoding="utf-8"), "keep")


if __name__ == "__main__":
    unittest.main()
