"""Development team server for the DIERS RefHub PWA v0.11.0."""

import argparse
import base64
import hashlib
import ipaddress
from io import BytesIO
import json
import mimetypes
import os
import re
import sqlite3
import ssl
import sys
import tempfile
import threading
import zipfile
import zlib
from contextlib import closing
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "original-v0.17.4"))
from refhub_team import BIB_FIELDS, TeamHandler, TeamStore, public_data, utc, valid_uuid
from refhub_team_assets import MAX_ASSET, MAX_WIRE, validate as validate_team_asset
from refhub_pdf_export import make_pdf
from refhub_word_export import WordExportError, make_docx


def valid_ref_id(value):
    return isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,99}", value) is not None


class PwaTeamStore(TeamStore):
    def __init__(self, path):
        super().__init__(path)
        with self.lock, closing(self.connect()) as db, db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS pwa_pdf_permissions("
                "cid TEXT NOT NULL,rid TEXT NOT NULL,digest TEXT NOT NULL,"
                "reader_access INTEGER NOT NULL CHECK(reader_access IN (0,1)),"
                "PRIMARY KEY(cid,rid,digest))"
            )

    def issue_token(self, user_id):
        import secrets

        if not valid_uuid(user_id):
            raise ValueError("Ungültige Benutzer-ID.")
        token = secrets.token_urlsafe(32)
        with self.lock, closing(self.connect()) as db, db:
            if not db.execute("SELECT 1 FROM users WHERE id=?", (user_id,)).fetchone():
                raise ValueError("Benutzer nicht gefunden.")
            db.execute("INSERT INTO tokens VALUES (?,?)",
                       (hashlib.sha256(token.encode()).hexdigest(), user_id))
        return token

    def revoke_user(self, user_id):
        if not valid_uuid(user_id):
            raise ValueError("Ungültige Benutzer-ID.")
        with self.lock, closing(self.connect()) as db, db:
            if not db.execute("SELECT 1 FROM users WHERE id=?", (user_id,)).fetchone():
                return False
            db.execute("DELETE FROM tokens WHERE user_id=?", (user_id,))
        return True

    def list_users(self):
        with closing(self.connect()) as db:
            rows = db.execute("SELECT id,label FROM users ORDER BY label,id").fetchall()
        return [{"id": row[0], "label": row[1]} for row in rows]

    def put_ref(self, cid, user_id, rid, data, expected_revision, operation_id=None, delete=False):
        if not valid_uuid(cid) or not valid_ref_id(rid) or not isinstance(data, dict):
            return 400, {"error": "invalid_payload"}
        if not isinstance(expected_revision, int) or isinstance(expected_revision, bool) or expected_revision < 0:
            return 400, {"error": "expected_revision_required"}
        if operation_id is not None and not valid_uuid(operation_id):
            return 400, {"error": "invalid_operation_id"}
        if delete and data:
            return 400, {"error": "invalid_payload"}
        if set(data) - BIB_FIELDS or any(
            not isinstance(value, (str, int, type(None))) or isinstance(value, bool)
            for value in data.values()
        ):
            return 400, {"error": "private_fields_forbidden"}
        if data.get("id") not in (None, rid):
            return 400, {"error": "identity_mismatch"}

        clean_data = {} if delete else dict(data, id=rid)
        serialized = json.dumps(clean_data, ensure_ascii=False, sort_keys=True)
        if len(serialized.encode("utf-8")) > 1024 * 1024:
            return 413, {"error": "too_large"}
        request_hash = hashlib.sha256(
            json.dumps([cid, rid, expected_revision, clean_data, delete],
                       ensure_ascii=False, sort_keys=True).encode("utf-8")
        ).hexdigest()

        with self.lock, closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            role = self.role(db, cid, user_id)
            if role is None:
                return 404, {"error": "not_found"}
            if role == "reader":
                return 403, {"error": "forbidden"}
            if operation_id:
                receipt = db.execute(
                    "SELECT request_hash,result_json FROM operation_receipts WHERE user_id=? AND operation_id=?",
                    (user_id, operation_id),
                ).fetchone()
                if receipt:
                    if receipt[0] != request_hash:
                        return 409, {"error": "operation_id_reused"}
                    return 200, dict(json.loads(receipt[1]), replayed=True)
            row = db.execute(
                "SELECT revision,data_json,deleted FROM team_refs WHERE collection_id=? AND id=?",
                (cid, rid),
            ).fetchone()
            actual = row[0] if row else 0
            if actual != expected_revision:
                current = public_data(json.loads(row[1])) if row and not row[2] else None
                return 409, {"error": "revision_conflict", "current_revision": actual, "current_data": current}
            revision = actual + 1
            changed_at = utc()
            db.execute(
                "INSERT INTO team_refs(collection_id,id,revision,data_json,changed_by,changed_at,deleted) "
                "VALUES (?,?,?,?,?,?,?) ON CONFLICT(collection_id,id) DO UPDATE SET "
                "revision=excluded.revision,data_json=excluded.data_json,changed_by=excluded.changed_by,"
                "changed_at=excluded.changed_at,deleted=excluded.deleted",
                (cid, rid, revision, serialized, user_id, changed_at, int(delete)),
            )
            db.execute(
                "INSERT INTO change_audit(collection_id,ref_id,revision,user_id,before_json,after_json,changed_at) "
                "VALUES(?,?,?,?,?,?,?)",
                (cid, rid, revision, user_id, row[1] if row else None, serialized, changed_at),
            )
            result = {"id": rid, "revision": revision}
            if delete:
                db.execute(
                    "INSERT INTO asset_audit(cid,rid,kind,digest,name,actor,action,changed_at) "
                    "SELECT cid,rid,kind,digest,name,?,'reference_deleted',? FROM team_assets "
                    "WHERE cid=? AND rid=? AND kind='pdf'",
                    (user_id, changed_at, cid, rid),
                )
                db.execute("DELETE FROM team_assets WHERE cid=? AND rid=? AND kind='pdf'", (cid, rid))
                db.execute("DELETE FROM pwa_pdf_permissions WHERE cid=? AND rid=?", (cid, rid))
                result["deleted"] = True
            if operation_id:
                db.execute(
                    "INSERT INTO operation_receipts VALUES (?,?,?,?)",
                    (user_id, operation_id, request_hash, json.dumps(result)),
                )
        return 200, result

    def reference_history(self, cid, rid, user_id):
        with self.lock, closing(self.connect()) as db:
            if self.role(db, cid, user_id) is None:
                return None
            rows = db.execute(
                "SELECT a.revision,a.user_id,u.label,a.before_json,a.after_json,a.changed_at "
                "FROM change_audit a LEFT JOIN users u ON u.id=a.user_id "
                "WHERE a.collection_id=? AND a.ref_id=? ORDER BY a.revision DESC",
                (cid, rid),
            ).fetchall()
        history = []
        for revision, actor_id, label, before_json, after_json, changed_at in rows:
            before = json.loads(before_json) if before_json else {}
            after = json.loads(after_json) if after_json else {}
            fields = sorted(key for key in set(before) | set(after) if before.get(key) != after.get(key))
            history.append({
                "revision": revision,
                "actor_id": actor_id,
                "actor": label or "Unbekannt",
                "changed_at": changed_at,
                "fields": fields,
                "deleted": bool(not after),
            })
        return history

    def handle_pdf_asset(self, user_id, collection_id, reference_id, method, digest=None, body=None):
        if (not valid_uuid(collection_id) or not valid_ref_id(reference_id) or
                digest is not None and re.fullmatch(r"[a-f0-9]{64}", digest) is None):
            return 404, {"error": "not_found"}

        key = (collection_id, reference_id, "pdf")
        with self.lock, closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE" if method != "GET" else "BEGIN")
            role = self.role(db, collection_id, user_id)
            reference = db.execute(
                "SELECT 1 FROM team_refs WHERE collection_id=? AND id=? AND deleted=0",
                (collection_id, reference_id),
            ).fetchone()
            if role is None or reference is None:
                return 404, {"error": "not_found"}
            if method == "GET":
                if digest is None:
                    if role == "reader":
                        rows = db.execute(
                            "SELECT a.digest,a.name,length(a.content) FROM team_assets a "
                            "LEFT JOIN pwa_pdf_permissions p "
                            "ON p.cid=a.cid AND p.rid=a.rid AND p.digest=a.digest "
                            "WHERE a.cid=? AND a.rid=? AND a.kind=? "
                            "AND COALESCE(p.reader_access,1)=1 ORDER BY a.name,a.digest", key,
                        ).fetchall()
                        return 200, {"assets": [
                            {"digest": row[0], "name": row[1], "size": row[2]} for row in rows
                        ]}
                    rows = db.execute(
                        "SELECT a.digest,a.name,length(a.content),COALESCE(p.reader_access,1) "
                        "FROM team_assets a LEFT JOIN pwa_pdf_permissions p "
                        "ON p.cid=a.cid AND p.rid=a.rid AND p.digest=a.digest "
                        "WHERE a.cid=? AND a.rid=? AND a.kind=? ORDER BY a.name,a.digest", key,
                    ).fetchall()
                    return 200, {"assets": [
                        {"digest": row[0], "name": row[1], "size": row[2],
                         "reader_access": bool(row[3])} for row in rows
                    ]}
                row = db.execute(
                    "SELECT a.name,a.content,COALESCE(p.reader_access,1) FROM team_assets a "
                    "LEFT JOIN pwa_pdf_permissions p "
                    "ON p.cid=a.cid AND p.rid=a.rid AND p.digest=a.digest "
                    "WHERE a.cid=? AND a.rid=? AND a.kind=? AND a.digest=?", key + (digest,),
                ).fetchone()
                if row is None or (role == "reader" and not row[2]):
                    return 404, {"error": "not_found"}
                return 200, {
                    "name": row[0],
                    "digest": digest,
                    "content": base64.b64encode(row[1]).decode("ascii"),
                }

            if role not in ("owner", "editor"):
                return 403, {"error": "forbidden"}
            if method == "PATCH":
                if (digest is None or not isinstance(body, dict) or set(body) != {"reader_access"} or
                        not isinstance(body["reader_access"], bool)):
                    return 400, {"error": "invalid_payload"}
                asset = db.execute(
                    "SELECT name FROM team_assets WHERE cid=? AND rid=? AND kind=? AND digest=?",
                    key + (digest,),
                ).fetchone()
                if asset is None:
                    return 404, {"error": "not_found"}
                current = db.execute(
                    "SELECT reader_access FROM pwa_pdf_permissions WHERE cid=? AND rid=? AND digest=?",
                    key[:2] + (digest,),
                ).fetchone()
                old_access = bool(current[0]) if current else True
                reader_access = body["reader_access"]
                if old_access != reader_access:
                    changed_at = utc()
                    db.execute(
                        "INSERT INTO pwa_pdf_permissions(cid,rid,digest,reader_access) VALUES(?,?,?,?) "
                        "ON CONFLICT(cid,rid,digest) DO UPDATE SET reader_access=excluded.reader_access",
                        key[:2] + (digest, int(reader_access)),
                    )
                    db.execute(
                        "INSERT INTO asset_audit(cid,rid,kind,digest,name,actor,action,changed_at) "
                        "VALUES(?,?,?,?,?,?,?,?)",
                        key + (digest, asset[0], user_id, "permissions_changed", changed_at),
                    )
                return 200, {"reader_access": reader_access}
            if method == "DELETE":
                if digest is None:
                    return 400, {"error": "invalid_payload"}
                row = db.execute(
                    "SELECT name FROM team_assets WHERE cid=? AND rid=? AND kind=? AND digest=?",
                    key + (digest,),
                ).fetchone()
                if row is None:
                    return 404, {"error": "not_found"}
                db.execute(
                    "INSERT INTO asset_audit(cid,rid,kind,digest,name,actor,action,changed_at) "
                    "VALUES(?,?,?,?,?,?,?,?)",
                    key + (digest, row[0], user_id, "removed", utc()),
                )
                db.execute(
                    "DELETE FROM team_assets WHERE cid=? AND rid=? AND kind=? AND digest=?",
                    key + (digest,),
                )
                db.execute(
                    "DELETE FROM pwa_pdf_permissions WHERE cid=? AND rid=? AND digest=?",
                    key[:2] + (digest,),
                )
                return 200, {"deleted": True}
            if method != "PUT" or digest is None:
                return 400, {"error": "invalid_payload"}

            try:
                if not isinstance(body, dict) or set(body) not in (
                    {"name", "content"}, {"name", "content", "reader_access"}
                ):
                    raise ValueError()
                name = body["name"]
                raw = base64.b64decode(body["content"], validate=True)
                reader_access = body.get("reader_access", True)
                if (not isinstance(name, str) or not 1 <= len(name) <= 180 or
                        any(ord(char) < 32 or char in "/\\:" for char in name) or
                        not name.lower().endswith(".pdf") or len(raw) > MAX_ASSET or
                        not isinstance(reader_access, bool)):
                    raise ValueError()
                if hashlib.sha256(raw).hexdigest() != digest:
                    raise ValueError()
                validate_team_asset("pdf", raw)
            except (ValueError, TypeError, KeyError):
                return 400, {"error": "invalid_asset"}

            inserted = db.execute(
                "INSERT OR IGNORE INTO team_assets(cid,rid,kind,digest,name,content) "
                "VALUES(?,?,?,?,?,?)",
                key + (digest, name, raw),
            ).rowcount
            current = db.execute(
                "SELECT reader_access FROM pwa_pdf_permissions WHERE cid=? AND rid=? AND digest=?",
                key[:2] + (digest,),
            ).fetchone()
            old_access = bool(current[0]) if current else True
            db.execute(
                "INSERT INTO pwa_pdf_permissions(cid,rid,digest,reader_access) VALUES(?,?,?,?) "
                "ON CONFLICT(cid,rid,digest) DO UPDATE SET reader_access=excluded.reader_access",
                key[:2] + (digest, int(reader_access)),
            )
            changed_at = utc()
            if inserted:
                db.execute(
                    "INSERT INTO asset_audit(cid,rid,kind,digest,name,actor,action,changed_at) "
                    "VALUES(?,?,?,?,?,?,?,?)",
                    key + (digest, name, user_id, "shared", changed_at),
                )
            if old_access != reader_access:
                db.execute(
                    "INSERT INTO asset_audit(cid,rid,kind,digest,name,actor,action,changed_at) "
                    "VALUES(?,?,?,?,?,?,?,?)",
                    key + (digest, name, user_id, "permissions_changed", changed_at),
                )
            return 200, {"digest": digest, "reader_access": reader_access}


class PwaTeamHandler(TeamHandler):
    store = None
    WORD_TEMPLATE_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.template"
    WORD_DOCUMENT_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    def reply(self, status, payload):
        encoded = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        if isinstance(self.connection, ssl.SSLSocket):
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        self.end_headers()
        self.wfile.write(encoded)

    def _static_response(self, head_only=False):
        path = unquote(urlsplit(self.path).path)
        relative = "index.html" if path in ("", "/") else path.lstrip("/")
        if "\\" in relative or "\x00" in relative or any(part in (".", "..") for part in relative.split("/")):
            return self.reply(404, {"error": "not_found"})
        candidate = (ROOT / relative).resolve()
        allowed = (
            candidate == (ROOT / "index.html").resolve()
            or candidate == (ROOT / "manifest.webmanifest").resolve()
            or candidate == (ROOT / "service-worker.js").resolve()
            or candidate == (ROOT / "pwa-bootstrap.js").resolve()
            or (candidate.parent == (ROOT / "assets").resolve() and candidate.suffix.lower() in {
                ".js", ".css", ".svg", ".png", ".webp", ".ico", ".woff2"
            })
        )
        if not allowed or not candidate.is_file():
            return self.reply(404, {"error": "not_found"})
        content = candidate.read_bytes()
        content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        self.send_response(200)
        self.send_header("Content-Type", content_type + ("; charset=utf-8" if content_type.startswith("text/") or content_type in {
            "application/javascript", "application/manifest+json"
        } else ""))
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header(
            "Content-Security-Policy",
            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; connect-src 'self' https://eutils.ncbi.nlm.nih.gov "
            "https://www.ebi.ac.uk https://api.openalex.org https://api.crossref.org; "
            "object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
        )
        self.end_headers()
        if not head_only:
            self.wfile.write(content)
        return None

    def _word_request_allowed(self):
        port = self.server.server_port
        scheme = "https" if isinstance(self.connection, ssl.SSLSocket) else "http"
        hosts = {f"127.0.0.1:{port}", f"localhost:{port}"}
        origins = {f"{scheme}://{host}" for host in hosts}
        origin = self.headers.get("Origin")
        return (self.headers.get("Host", "").lower() in hosts and
                (origin is None or origin.rstrip("/") in origins))

    def _word_templates_dir(self):
        return self.store.path.parent / "WordTemplates"

    def _word_template_path(self, template_id):
        if template_id in (None, "", "default"):
            return ROOT / "original-v0.17.4" / "ExportTemplate.dotx"
        if not isinstance(template_id, str) or not re.fullmatch(r"[a-f0-9]{64}", template_id):
            raise WordExportError("Unbekannte Word-Vorlage.")
        directory = self._word_templates_dir().resolve()
        candidate = directory / f"{template_id}.dotx"
        if candidate.is_symlink() or not candidate.is_file() or candidate.resolve().parent != directory:
            raise WordExportError("Word-Vorlage nicht gefunden.")
        return candidate

    def _word_template_list(self):
        templates = [{"id": "default", "name": "ExportTemplate.dotx (Standard)"}]
        directory = self._word_templates_dir()
        if directory.is_dir():
            for candidate in sorted(directory.glob("*.dotx")):
                if (re.fullmatch(r"[a-f0-9]{64}\.dotx", candidate.name) and
                        not candidate.is_symlink() and candidate.is_file()):
                    templates.append({"id": candidate.stem, "name": candidate.stem[:12] + "… (eigene Vorlage)"})
        return templates

    def _read_word_body(self, limit):
        try:
            size = int(self.headers.get("Content-Length", "-1"))
        except ValueError:
            return None, (400, {"error": "Ungültige Anfragedatenmenge."})
        if size < 2:
            return None, (400, {"error": "Ungültige Anfragedatenmenge."})
        if size > limit:
            return None, (413, {"error": "Anfragedaten überschreiten das Größenlimit."})
        data = self.rfile.read(size)
        if len(data) != size:
            return None, (400, {"error": "Anfrage wurde unvollständig übertragen."})
        return data, None

    def _import_word_template(self, data):
        if not 100 <= len(data) <= 5_000_000:
            raise WordExportError("Ungültige DOTX-Dateigröße (100 Bytes bis 5 MB).")
        try:
            with zipfile.ZipFile(BytesIO(data)) as archive:
                entries = archive.infolist()
                if len(entries) > 2000 or sum(entry.file_size for entry in entries) > 20_000_000:
                    raise WordExportError("Vorlage ist zu groß.")
                if len({entry.filename for entry in entries}) != len(entries) or archive.testzip() is not None:
                    raise WordExportError("Vorlage ist beschädigt.")
                content_types = archive.read("[Content_Types].xml")
                if b"application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml" not in content_types:
                    raise WordExportError("Bitte eine echte DOTX-Datei auswählen.")
                document = archive.read("word/document.xml").decode("utf-8")
                structure = re.search(
                    r"(<w:body(?:\s[^>]*)?>)(.*?)(<w:sectPr\b[^>]*>.*?</w:sectPr>\s*</w:body>)",
                    document, re.S,
                )
                if not structure:
                    raise WordExportError("Unbekannte Vorlagenstruktur.")
                has_body_text = re.search(r"<w:t(?:\s[^>]*)?>[^<\s]+</w:t>", structure.group(2), re.S)
                if "REFHUB_REFERENCES" not in document and has_body_text:
                    raise WordExportError("Eigene DOTX benötigt die Einfügemarke REFHUB_REFERENCES im Dokumenttext.")
        except (zipfile.BadZipFile, KeyError, AttributeError, UnicodeDecodeError,
                RuntimeError, zlib.error) as error:
            raise WordExportError("Ungültige DOTX-Datei.") from error

        template_id = hashlib.sha256(data).hexdigest()
        directory = self._word_templates_dir()
        directory.mkdir(parents=True, exist_ok=True)
        destination = directory / f"{template_id}.dotx"
        descriptor, temporary_name = tempfile.mkstemp(prefix=template_id + ".", suffix=".tmp", dir=directory)
        temporary = Path(temporary_name)
        try:
            with os.fdopen(descriptor, "wb") as stream:
                stream.write(data)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, destination)
        finally:
            if temporary.exists():
                temporary.unlink()
        return {"id": template_id, "saved": True}

    def _send_word_document(self, data, extension):
        self.send_response(200)
        content_type = "application/pdf" if extension == "pdf" else self.WORD_DOCUMENT_MIME
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Disposition",
                         f'attachment; filename="DIERS_RefHub_Literaturverzeichnis.{extension}"')
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        if isinstance(self.connection, ssl.SSLSocket):
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/api/word/templates":
            if not self._word_request_allowed():
                return self.reply(403, {"error": "Origin nicht erlaubt."})
            return self.reply(200, {"templates": self._word_template_list()})
        if path.startswith("/v1/"):
            if path == "/v1/health":
                return self.reply(200, {
                    "status": "ok",
                    "api": "0.11.0",
                    "features": ["collections", "roles", "revisioned_references", "audit_history",
                                 "team_pdf_assets", "team_pdf_reader_permissions", "docx_export",
                                 "pdf_export", "dotx_templates"],
                    "network_ready": isinstance(self.connection, ssl.SSLSocket),
                })
            if self._pwa_pdf_asset_route("GET"):
                return
            if path == "/v1/me":
                user_id = self.auth()
                if user_id is None:
                    return self.reply(401, {"error": "unauthorized"})
                user = next((item for item in self.store.list_users() if item["id"] == user_id), None)
                return self.reply(200, {"user_id": user_id, "label": user["label"] if user else user_id})
            parts = path.strip("/").split("/")
            if (len(parts) == 6 and parts[:2] == ["v1", "collections"] and
                    parts[3] == "references" and parts[5] == "history" and
                    valid_uuid(parts[2]) and valid_ref_id(parts[4])):
                user_id = self.auth()
                if user_id is None:
                    return self.reply(401, {"error": "unauthorized"})
                history = self.store.reference_history(parts[2], parts[4], user_id)
                if history is None:
                    return self.reply(404, {"error": "not_found"})
                return self.reply(200, {"history": history})
            return super().do_GET()
        self._static_response()

    def do_HEAD(self):
        self._static_response(head_only=True)

    def do_POST(self):
        path = urlsplit(self.path).path
        if path not in ("/api/export/docx", "/api/export/pdf", "/api/word/templates"):
            return super().do_POST()
        if not self._word_request_allowed():
            return self.reply(403, {"error": "Origin nicht erlaubt."})
        if path == "/api/word/templates":
            if self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower() != self.WORD_TEMPLATE_MIME:
                return self.reply(415, {"error": "DOTX-Vorlage muss als Office-Template übertragen werden."})
            data, error = self._read_word_body(5_000_000)
            if error:
                return self.reply(*error)
            try:
                return self.reply(200, self._import_word_template(data))
            except WordExportError as error:
                return self.reply(400, {"error": str(error)})

        if self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower() != "application/json":
            return self.reply(415, {"error": "Exportdaten müssen JSON sein."})
        raw, error = self._read_word_body(3_000_000)
        if error:
            return self.reply(*error)
        try:
            payload = json.loads(raw.decode("utf-8"))
            if not isinstance(payload, dict) or set(payload) - {"entries", "subtitle", "templateId"}:
                raise WordExportError("Ungültige Exportdaten.")
            document = make_docx(self._word_template_path(payload.get("templateId", "default")), payload)
            extension = path.rsplit("/", 1)[-1]
            if extension == "pdf":
                document = make_pdf(document)
            return self._send_word_document(document, extension)
        except (WordExportError, ValueError, TypeError, UnicodeDecodeError, json.JSONDecodeError) as error:
            return self.reply(400, {"error": str(error)})
        except (OSError, zipfile.BadZipFile) as error:
            return self.reply(500, {"error": "Word-Export nicht verfügbar: " + str(error)})

    def do_PUT(self):
        user_id = self.auth()
        if user_id is None:
            return self.reply(401, {"error": "unauthorized"})
        if self._pwa_pdf_asset_route("PUT", user_id):
            return
        parts = urlsplit(self.path).path.strip("/").split("/")
        if (len(parts) != 5 or parts[:2] != ["v1", "collections"] or
                parts[3] != "references" or not valid_uuid(parts[2]) or not valid_ref_id(parts[4])):
            return super().do_PUT()
        body, error = self.read_body()
        if error:
            return self.reply(*error)
        if set(body) not in ({"data", "expected_revision"}, {"data", "expected_revision", "operation_id"}):
            return self.reply(400, {"error": "invalid_payload"})
        status, payload = self.store.put_ref(
            parts[2], user_id, parts[4], body["data"], body["expected_revision"], body.get("operation_id")
        )
        return self.reply(status, payload)

    def do_DELETE(self):
        user_id = self.auth()
        if user_id is None:
            return self.reply(401, {"error": "unauthorized"})
        if self._pwa_pdf_asset_route("DELETE", user_id):
            return
        parts = urlsplit(self.path).path.strip("/").split("/")
        if (len(parts) != 5 or parts[:2] != ["v1", "collections"] or
                parts[3] != "references" or not valid_uuid(parts[2]) or not valid_ref_id(parts[4])):
            return super().do_DELETE()
        body, error = self.read_body()
        if error:
            return self.reply(*error)
        if set(body) != {"expected_revision", "operation_id"}:
            return self.reply(400, {"error": "invalid_payload"})
        status, payload = self.store.put_ref(
            parts[2], user_id, parts[4], {}, body["expected_revision"], body["operation_id"], delete=True
        )
        return self.reply(status, payload)

    def do_PATCH(self):
        user_id = self.auth()
        if user_id is None:
            return self.reply(401, {"error": "unauthorized"})
        if self._pwa_pdf_asset_route("PATCH", user_id):
            return
        return self.reply(404, {"error": "not_found"})

    def _pwa_pdf_asset_route(self, method, user_id=None):
        parts = urlsplit(self.path).path.strip("/").split("/")
        if (len(parts) not in (6, 7) or parts[:2] != ["v1", "collections"] or
                parts[3:5] != ["assets", "pdf"] or not valid_uuid(parts[2]) or
                not valid_ref_id(parts[5])):
            return False
        if user_id is None:
            user_id = self.auth()
            if user_id is None:
                self.reply(401, {"error": "unauthorized"})
                return True
        body = None
        if method in ("PUT", "PATCH"):
            body, error = self.read_body(MAX_WIRE if method == "PUT" else 1024 * 1024)
            if error:
                self.reply(*error)
                return True
        status, payload = self.store.handle_pdf_asset(
            user_id, parts[2], parts[5], method, parts[6] if len(parts) == 7 else None, body,
        )
        self.reply(status, payload)
        return True


def make_pwa_server(store, port=8890, bind="127.0.0.1", cert=None, key=None):
    address = ipaddress.ip_address(bind)
    if address.version != 4 or bool(cert) != bool(key) or (not address.is_loopback and not cert):
        raise ValueError("LAN-Bindung erfordert IPv4 und TLS-Zertifikat samt Schlüssel.")
    context = None
    if cert:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        context.load_cert_chain(cert, key)

    class Handler(PwaTeamHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(15)

    Handler.store = store
    server = ThreadingHTTPServer((bind, port), Handler)
    server.daemon_threads = True
    if context:
        original_finish = server.finish_request

        def finish_request(request, client_address):
            request.settimeout(10)
            with context.wrap_socket(request, server_side=True) as secured:
                original_finish(secured, client_address)

        server.finish_request = finish_request
    return server


def default_data_dir():
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        return Path(local_app_data) / "DIERS RefHub" / "TeamServer-v0.5.0"
    return Path.home() / ".local" / "share" / "diers-refhub-teamserver-v050"


def backup_database(source_path, output_path):
    source_path = Path(source_path).expanduser().resolve()
    output_path = Path(output_path).expanduser().resolve()
    if not source_path.is_file() or source_path == output_path:
        raise ValueError("Quell- und Zieldatenbank sind ungültig.")
    if output_path.exists():
        raise FileExistsError("Backup-Ziel existiert bereits; es wird nicht überschrieben.")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary_name = tempfile.mkstemp(prefix=output_path.name + ".", suffix=".tmp",
                                           dir=output_path.parent)
    os.close(fd)
    temporary_path = Path(temporary_name)
    try:
        with closing(sqlite3.connect(f"file:{source_path.as_posix()}?mode=ro", uri=True)) as source, \
                closing(sqlite3.connect(str(temporary_path))) as target:
            source.backup(target)
            if target.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
                raise RuntimeError("Datenbanksicherung besteht die Integritätsprüfung nicht.")
        os.replace(temporary_path, output_path)
    except BaseException:
        temporary_path.unlink(missing_ok=True)
        raise
    return output_path


def main(argv=None):
    parser = argparse.ArgumentParser(description="DIERS RefHub PWA v0.11.0 Teamserver")
    parser.add_argument("--db", type=Path, default=default_data_dir() / "team.sqlite3")
    commands = parser.add_subparsers(dest="command", required=True)
    server = commands.add_parser("serve")
    server.add_argument("--port", type=int, default=8890)
    server.add_argument("--bind", default="127.0.0.1")
    server.add_argument("--cert")
    server.add_argument("--key")
    commands.add_parser("create-user").add_argument("label")
    commands.add_parser("list-users")
    commands.add_parser("issue-token").add_argument("user_id")
    commands.add_parser("revoke-user").add_argument("user_id")
    backup = commands.add_parser("backup")
    backup.add_argument("--output", type=Path, required=True)
    args = parser.parse_args(argv)
    store = PwaTeamStore(args.db)
    if args.command == "serve":
        with make_pwa_server(store, args.port, args.bind, args.cert, args.key) as server:
            print(f"PWA v0.11.0 Teamserver {args.bind}:{server.server_port} TLS={bool(args.cert)}", flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                pass
    elif args.command == "create-user":
        user_id, token = store.create_user(args.label)
        print(f"user_id: {user_id}\nBearer token (wird nur einmal angezeigt): {token}")
    elif args.command == "list-users":
        for user in store.list_users():
            print(f"{user['id']}  {user['label']}")
    elif args.command == "issue-token":
        print("Bearer token (wird nur einmal angezeigt):", store.issue_token(args.user_id))
    elif args.command == "revoke-user":
        if not store.revoke_user(args.user_id):
            raise SystemExit("Benutzer nicht gefunden.")
        print("Alle Tokens des Benutzers widerrufen.")
    elif args.command == "backup":
        print("Backup:", backup_database(args.db, args.output))


if __name__ == "__main__":
    main()
