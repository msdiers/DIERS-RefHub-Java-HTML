"""Tests for automatic, non-destructive pre-migration backups."""
import importlib.util
from pathlib import Path
import sqlite3
import tempfile
import unittest
from unittest.mock import patch

APP=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('refhub_backup_tests', APP/'refhub_local.py')
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)

class AutomaticMigrationBackups(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory();self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.db=self.root/'RefHub_library.sqlite3'
        mod.SQLITE_DB=self.db
        mod.PDF_BASE=self.root/'RefHub_PDFs'
        mod.PDF_INDEX=self.root/'RefHub_PDFs_index.json'
    def legacy(self):
        with sqlite3.connect(self.db) as con:
            con.execute('CREATE TABLE app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
            con.execute("INSERT INTO app_state VALUES ('sentinel','preserve')")
            con.execute('PRAGMA user_version=2')
    def test_migration_creates_verified_unchanged_restore_point(self):
        self.legacy()
        with mod.storage_connect() as con:
            self.assertEqual(con.execute('PRAGMA user_version').fetchone()[0],7)
        backups=list((self.root/'Backups').glob('*.sqlite3'))
        self.assertEqual(len(backups),1)
        with sqlite3.connect(backups[0]) as con:
            self.assertEqual(con.execute('PRAGMA user_version').fetchone()[0],2)
            self.assertEqual(con.execute("SELECT value FROM app_state WHERE key='sentinel'").fetchone()[0],'preserve')
            self.assertEqual(con.execute('PRAGMA integrity_check').fetchone()[0],'ok')
    def test_no_backup_repeated_for_same_schema(self):
        self.legacy()
        with mod.storage_connect():pass
        with mod.storage_connect():pass
        self.assertEqual(len(list((self.root/'Backups').glob('*.sqlite3'))),1)
    def test_empty_first_install_creates_no_backup(self):
        with mod.storage_connect():pass
        self.assertFalse((self.root/'Backups').exists())
    def test_no_pdf_copies_in_migration_backup(self):
        self.legacy();mod.PDF_BASE.mkdir();(mod.PDF_BASE/'1-Test-2024.pdf').write_bytes(b'%PDF-example')
        with mod.storage_connect():pass
        self.assertEqual(len(list((self.root/'Backups').rglob('*.pdf'))),0)
        self.assertTrue((mod.PDF_BASE/'1-Test-2024.pdf').is_file())
    def test_backup_failure_blocks_migration(self):
        self.legacy()
        with patch.object(mod, 'ensure_pre_migration_backup',side_effect=OSError('Disk full')):
            with self.assertRaisesRegex(OSError,'Disk full'):
                with mod.storage_connect():pass
        with sqlite3.connect(self.db) as con:
            self.assertEqual(con.execute('PRAGMA user_version').fetchone()[0],2)

if __name__=='__main__':unittest.main()
