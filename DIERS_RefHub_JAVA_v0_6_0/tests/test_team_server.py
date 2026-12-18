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
        self.assertIn(b"PWA v0.6.0", html)
        self.assertEqual(headers.get("X-Frame-Options"), "DENY")
        self.assertIn("frame-ancestors 'none'", headers.get("Content-Security-Policy", ""))
        self.assertEqual(self.request("/team_server.py")[0], 404)
        self.assertEqual(self.request("/references/ANFORDERUNGSREGISTER.csv")[0], 404)
        with self.assertRaises(ValueError):
            make_pwa_server(self.store, port=0, bind="0.0.0.0")

    def test_health_reports_pwa_version_without_cache(self):
        status, health, headers = self.request("/v1/health")
        self.assertEqual(status, 200)
        self.assertEqual(health["api"], "0.6.0")
        self.assertFalse(health["network_ready"])
        self.assertEqual(headers.get("Cache-Control"), "no-store")

    def test_server_backup_is_consistent_and_restorable(self):
        self.store.create_collection(self.owner_id, "Backup collection")
        backup = self.root / "backups" / "team.sqlite3"
        self.assertEqual(backup_database(self.store.path, backup), backup.resolve())
        from sqlite3 import connect
        with closing(connect(backup)) as database:
            self.assertEqual(database.execute("PRAGMA integrity_check").fetchone()[0], "ok")
            self.assertEqual(database.execute("SELECT count(*) FROM users").fetchone()[0], 3)


if __name__ == "__main__":
    unittest.main()
