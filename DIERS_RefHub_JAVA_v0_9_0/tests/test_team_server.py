import base64
import hashlib
import json
import tempfile
import threading
import unittest
import uuid
from contextlib import closing
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from team_server import PwaTeamStore, backup_database, make_pwa_server


def pdf_fixture():
    content = bytearray(b"%PDF-1.4\n")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> >>",
    ]
    offsets = []
    for number, body in enumerate(objects, 1):
        offsets.append(len(content))
        content.extend(f"{number} 0 obj\n".encode() + body + b"\nendobj\n")
    xref = len(content)
    content.extend(b"xref\n0 4\n0000000000 65535 f \n")
    for offset in offsets:
        content.extend(f"{offset:010d} 00000 n \n".encode())
    content.extend(f"trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(content)


class TeamServerTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.root = Path(self.temporary.name)
        self.store = PwaTeamStore(self.root / "team.sqlite3")
        self.owner_id, self.owner_token = self.store.create_user("Owner")
        self.editor_id, self.editor_token = self.store.create_user("Editor")
        self.reader_id, self.reader_token = self.store.create_user("Reader")
        self.server = make_pwa_server(self.store, port=0, bind="127.0.0.1")
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.server.server_port}"

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=3)
        self.temporary.cleanup()

    def request(self, path, method="GET", token=None, body=None):
        headers = {}
        data = None
        if token:
            headers["Authorization"] = "Bearer " + token
        if body is not None:
            headers["Content-Type"] = "application/json"
            data = json.dumps(body).encode("utf-8")
        request = Request(self.base + path, data=data, headers=headers, method=method)
        try:
            response = urlopen(request, timeout=3)
        except HTTPError as error:
            response = error
        raw = response.read()
        payload = json.loads(raw) if response.headers.get("Content-Type", "").startswith("application/json") else raw
        return response.status, payload, response.headers

    def test_collection_acl_revisions_audit_and_revocation(self):
        status, _, _ = self.request("/v1/collections", method="POST", body={"name": "Shared"})
        self.assertEqual(status, 401)

        status, created, _ = self.request(
            "/v1/collections", method="POST", token=self.owner_token, body={"name": "Shared"}
        )
        self.assertEqual(status, 201)
        collection_id = created["id"]
        self.assertEqual(self.request("/v1/collections", token=self.reader_token)[1]["collections"], [])

        self.assertEqual(self.request(
            f"/v1/collections/{collection_id}/members/{self.editor_id}",
            method="PUT", token=self.owner_token, body={"role": "editor"},
        )[0], 200)
        self.assertEqual(self.request(
            f"/v1/collections/{collection_id}/members/{self.reader_id}",
            method="PUT", token=self.owner_token, body={"role": "reader"},
        )[0], 200)

        reference_id = "ref-1234abcd"
        operation_id = str(uuid.uuid4())
        initial = {"id": reference_id, "title": "Original", "authors": "A. Author"}
        path = f"/v1/collections/{collection_id}/references/{reference_id}"
        self.assertEqual(self.request(
            path, method="PUT", token=self.reader_token,
            body={"data": initial, "expected_revision": 0},
        )[0], 403)
        self.assertEqual(self.request(
            path, method="PUT", token=self.owner_token,
            body={"data": dict(initial, notes="private"), "expected_revision": 0},
        )[0], 400)
        status, result, _ = self.request(
            path, method="PUT", token=self.owner_token,
            body={"data": initial, "expected_revision": 0, "operation_id": operation_id},
        )
        self.assertEqual((status, result["revision"]), (200, 1))
        replay = self.request(
            path, method="PUT", token=self.owner_token,
            body={"data": initial, "expected_revision": 0, "operation_id": operation_id},
        )
        self.assertTrue(replay[1]["replayed"])

        edited = dict(initial, title="Editor version")
        self.assertEqual(self.request(
            path, method="PUT", token=self.editor_token,
            body={"data": edited, "expected_revision": 1},
        )[1]["revision"], 2)
        status, conflict, _ = self.request(
            path, method="PUT", token=self.owner_token,
            body={"data": dict(initial, title="Owner version"), "expected_revision": 1},
        )
        self.assertEqual(status, 409)
        self.assertEqual(conflict["current_data"]["title"], "Editor version")

        history = self.request(
            f"/v1/collections/{collection_id}/references/{reference_id}/history", token=self.reader_token
        )[1]["history"]
        self.assertEqual([item["revision"] for item in history], [2, 1])
        self.assertIn("title", history[0]["fields"])
        self.assertEqual(self.request(
            f"/v1/collections/{collection_id}/members", token=self.reader_token
        )[0], 403)

        self.assertEqual(self.request(
            f"/v1/collections/{collection_id}/members/{self.reader_id}",
            method="DELETE", token=self.owner_token,
        )[0], 200)
        self.assertEqual(self.request(
            f"/v1/collections/{collection_id}/references", token=self.reader_token
        )[0], 404)
        self.assertTrue(self.store.revoke_user(self.editor_id))
        self.assertEqual(self.request("/v1/collections", token=self.editor_token)[0], 401)

    def test_static_app_is_served_without_exposing_server_files(self):
        status, html, headers = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn(b"PWA v0.9.0", html)
        self.assertEqual(headers.get("X-Frame-Options"), "DENY")
        self.assertIn("frame-ancestors 'none'", headers.get("Content-Security-Policy", ""))
        self.assertEqual(self.request("/team_server.py")[0], 404)
        self.assertEqual(self.request("/references/ANFORDERUNGSREGISTER.csv")[0], 404)
        with self.assertRaises(ValueError):
            make_pwa_server(self.store, port=0, bind="0.0.0.0")

    def test_health_reports_pwa_version_without_cache(self):
        status, health, headers = self.request("/v1/health")
        self.assertEqual(status, 200)
        self.assertEqual(health["api"], "0.9.0")
        self.assertIn("team_pdf_reader_permissions", health["features"])
        self.assertFalse(health["network_ready"])
        self.assertEqual(headers.get("Cache-Control"), "no-store")

    def test_team_pdf_assets_are_explicit_and_role_scoped(self):
        status, collection, _ = self.request(
            "/v1/collections", method="POST", token=self.owner_token, body={"name": "PDF sharing"}
        )
        self.assertEqual(status, 201)
        collection_id = collection["id"]
        reference_id = "ref-team-pdf-1"
        self.assertEqual(self.request(
            f"/v1/collections/{collection_id}/members/{self.editor_id}",
            method="PUT", token=self.owner_token, body={"role": "editor"},
        )[0], 200)
        self.assertEqual(self.request(
            f"/v1/collections/{collection_id}/members/{self.reader_id}",
            method="PUT", token=self.owner_token, body={"role": "reader"},
        )[0], 200)
        reference_path = f"/v1/collections/{collection_id}/references/{reference_id}"
        self.assertEqual(self.request(
            reference_path, method="PUT", token=self.owner_token,
            body={"data": {"id": reference_id, "title": "Shared PDF"}, "expected_revision": 0},
        )[0], 200)

        asset_path = f"/v1/collections/{collection_id}/assets/pdf/{reference_id}"
        raw = pdf_fixture()
        digest = hashlib.sha256(raw).hexdigest()
        payload = {
            "name": "Shared paper.pdf",
            "content": base64.b64encode(raw).decode("ascii"),
            "reader_access": False,
        }

        status, _, headers = self.request(asset_path)
        self.assertEqual(status, 401)
        self.assertEqual(headers.get("Cache-Control"), "no-store")
        status, listed, _ = self.request(asset_path, token=self.reader_token)
        self.assertEqual((status, listed["assets"]), (200, []))
        self.assertEqual(self.request(f"{asset_path}/{'0' * 64}")[0], 401)
        self.assertEqual(self.request(
            f"{asset_path}/{digest}", method="PUT", token=self.reader_token, body=payload
        )[0], 403)

        status, invalid, _ = self.request(
            f"{asset_path}/{'0' * 64}", method="PUT", token=self.editor_token, body=payload
        )
        self.assertEqual((status, invalid["error"]), (400, "invalid_asset"))
        invalid_pdf = b"not a PDF file"
        invalid_digest = hashlib.sha256(invalid_pdf).hexdigest()
        status, invalid, _ = self.request(
            f"{asset_path}/{invalid_digest}", method="PUT", token=self.editor_token,
            body={"name": "invalid.pdf", "content": base64.b64encode(invalid_pdf).decode("ascii")},
        )
        self.assertEqual((status, invalid["error"]), (400, "invalid_asset"))

        status, uploaded, _ = self.request(
            f"{asset_path}/{digest}", method="PUT", token=self.owner_token, body=payload
        )
        self.assertEqual((status, uploaded["digest"], uploaded["reader_access"]), (200, digest, False))
        self.assertEqual(self.request(
            f"{asset_path}/{digest}", method="PUT", token=self.owner_token, body=payload
        )[0], 200)
        status, listed, headers = self.request(asset_path, token=self.reader_token)
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("Cache-Control"), "no-store")
        self.assertEqual(listed["assets"], [])
        self.assertEqual(self.request(f"{asset_path}/{digest}", token=self.reader_token)[0], 404)
        status, owner_list, _ = self.request(asset_path, token=self.owner_token)
        self.assertEqual(owner_list["assets"][0]["reader_access"], False)
        status, downloaded, _ = self.request(f"{asset_path}/{digest}", token=self.editor_token)
        self.assertEqual(status, 200)
        self.assertEqual(base64.b64decode(downloaded["content"], validate=True), raw)
        self.assertEqual(self.request(
            f"{asset_path}/{digest}", method="PATCH", token=self.reader_token,
            body={"reader_access": True},
        )[0], 403)
        self.assertEqual(self.request(
            f"{asset_path}/{digest}", method="PATCH", token=self.owner_token,
            body={"reader_access": "yes"},
        )[0], 400)
        status, permission, _ = self.request(
            f"{asset_path}/{digest}", method="PATCH", token=self.owner_token,
            body={"reader_access": True},
        )
        self.assertEqual((status, permission["reader_access"]), (200, True))
        status, listed, _ = self.request(asset_path, token=self.reader_token)
        self.assertEqual(listed["assets"], [{"digest": digest, "name": "Shared paper.pdf", "size": len(raw)}])
        status, downloaded, _ = self.request(f"{asset_path}/{digest}", token=self.reader_token)
        self.assertEqual(status, 200)
        self.assertEqual(downloaded["digest"], digest)
        self.assertEqual(base64.b64decode(downloaded["content"], validate=True), raw)

        outsider_id, outsider_token = self.store.create_user("Outsider")
        self.assertTrue(outsider_id)
        self.assertEqual(self.request(asset_path, token=outsider_token)[0], 404)
        self.assertEqual(self.request(f"{asset_path}/{digest}", token=outsider_token)[0], 404)
        self.assertEqual(self.request(
            f"{asset_path}/{digest}", method="DELETE", token=self.reader_token
        )[0], 403)
        self.assertEqual(self.request(
            f"{asset_path}/{digest}", method="DELETE", token=self.editor_token
        )[0], 200)

        status, _, _ = self.request(
            f"{asset_path}/{digest}", method="PUT", token=self.owner_token, body=payload
        )
        self.assertEqual(status, 200)
        with closing(self.store.connect()) as database, database:
            database.execute(
                "DELETE FROM pwa_pdf_permissions WHERE cid=? AND rid=? AND digest=?",
                (collection_id, reference_id, digest),
            )
        self.assertEqual(self.request(f"{asset_path}/{digest}", token=self.reader_token)[0], 200)
        status, _, _ = self.request(
            reference_path, method="DELETE", token=self.owner_token,
            body={"expected_revision": 1, "operation_id": str(uuid.uuid4())},
        )
        self.assertEqual(status, 200)
        self.assertEqual(self.request(asset_path, token=self.reader_token)[0], 404)
        with closing(self.store.connect()) as database:
            actions = [row[0] for row in database.execute(
                "SELECT action FROM asset_audit WHERE cid=? AND rid=? ORDER BY id",
                (collection_id, reference_id),
            )]
        self.assertEqual(
            actions,
            [
                "shared", "permissions_changed", "permissions_changed", "removed",
                "shared", "permissions_changed", "reference_deleted",
            ],
        )

    def test_server_backup_is_consistent_and_restorable(self):
        status, collection, _ = self.request(
            "/v1/collections", method="POST", token=self.owner_token,
            body={"name": "Backup collection"},
        )
        self.assertEqual(status, 201)
        collection_id = collection["id"]
        reference_id = "ref-backup-pdf"
        self.assertEqual(self.request(
            f"/v1/collections/{collection_id}/references/{reference_id}",
            method="PUT", token=self.owner_token,
            body={"data": {"id": reference_id, "title": "Backup PDF"}, "expected_revision": 0},
        )[0], 200)
        raw = pdf_fixture()
        digest = hashlib.sha256(raw).hexdigest()
        status, _, _ = self.request(
            f"/v1/collections/{collection_id}/assets/pdf/{reference_id}/{digest}",
            method="PUT", token=self.owner_token,
            body={
                "name": "Backup paper.pdf",
                "content": base64.b64encode(raw).decode("ascii"),
                "reader_access": False,
            },
        )
        self.assertEqual(status, 200)

        backup = self.root / "backups" / "team.sqlite3"
        self.assertEqual(backup_database(self.store.path, backup), backup.resolve())
        from sqlite3 import connect
        with closing(connect(backup)) as database:
            self.assertEqual(database.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(database.execute("SELECT count(*) FROM users").fetchone()[0], 3)
            self.assertEqual(
                database.execute(
                    "SELECT content FROM team_assets WHERE cid=? AND rid=? AND digest=?",
                    (collection_id, reference_id, digest),
                ).fetchone()[0],
                raw,
            )
            self.assertEqual(
                database.execute(
                    "SELECT reader_access FROM pwa_pdf_permissions WHERE cid=? AND rid=? AND digest=?",
                    (collection_id, reference_id, digest),
                ).fetchone()[0],
                0,
            )


if __name__ == "__main__":
    unittest.main()
