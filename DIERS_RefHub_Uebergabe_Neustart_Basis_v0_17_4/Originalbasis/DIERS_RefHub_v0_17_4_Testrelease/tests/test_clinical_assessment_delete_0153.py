"""Clinical deletion, audit integrity, schema independence and migrations."""
import sys,sqlite3,tempfile,unittest,json
from pathlib import Path
from unittest import mock
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import refhub_local as app
from refhub_clinical import DEFAULT_FIELDS,save_schema,save_evaluation,delete_evaluation,list_evaluations,list_audit,ValidationError

class AssessmentDelete0153(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
  p=mock.patch.object(app,'SQLITE_DB',Path(self.tmp.name)/'library.sqlite3');p.start();self.addCleanup(p.stop)
  with app.storage_connect() as db:db.execute("INSERT INTO references_library VALUES (?,?,?,?,?,?)",('r1',1,'Test article','','{}','2026'))
  self.schema=save_schema(app.storage_connect,{'name':'Custom','fields':DEFAULT_FIELDS+[{'key':'score','label':'Quality score','type':'number','required':False}]})
 def add(self,evaluator):return save_evaluation(app.storage_connect,{'ref_id':'r1','schema_id':self.schema['id'],'evaluator':evaluator,'values':{'inclusion':'Include','status':'Draft','rationale':'Relevant','score':4.5}})
 def test_delete_is_single_atomic_and_audited(self):
  a=self.add('Alice');b=self.add('Bob');result=delete_evaluation(app.storage_connect,a['id'])
  self.assertEqual(result['action'],'deleted');self.assertTrue(result['audit_recorded'])
  self.assertEqual([x['id'] for x in list_evaluations(app.storage_connect)],[b['id']]);audit=list_audit(app.storage_connect)
  self.assertEqual(len(audit),1);self.assertEqual(audit[0]['snapshot']['evaluator'],'Alice')
  self.assertEqual(audit[0]['snapshot']['values']['score'],4.5)
  with app.storage_connect() as db:
   self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
   self.assertEqual(db.execute('SELECT title FROM references_library WHERE id=?',('r1',)).fetchone()[0],'Test article')
 def test_repeated_or_unknown_deletion_does_not_log(self):
  a=self.add('Alice');delete_evaluation(app.storage_connect,a['id'])
  for identifier in (a['id'],'other','bad/?'):
   with self.assertRaises(ValidationError):delete_evaluation(app.storage_connect,identifier)
  self.assertEqual(len(list_audit(app.storage_connect)),1)
 def test_migration_from_v5_preserves_assessment_and_backup(self):
  a=self.add('Alice')
  with sqlite3.connect(app.SQLITE_DB) as db:
   db.execute('DROP TABLE clinical_audit');db.execute('PRAGMA user_version=5')
  with app.storage_connect() as db:
   self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],7)
  self.assertEqual(len(list_evaluations(app.storage_connect)),1)
  self.assertEqual(list_evaluations(app.storage_connect)[0]['id'],a['id'])
  backup=list((Path(self.tmp.name)/'Backups').glob('*.sqlite3'))
  self.assertEqual(len(backup),1)
  with sqlite3.connect(backup[0]) as db:self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],5)
if __name__=='__main__':unittest.main()
