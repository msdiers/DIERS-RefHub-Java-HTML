"""Schema deletion/archiving, data preservation, and legacy migrations."""
import tempfile,unittest,sqlite3,sys
from pathlib import Path
from unittest import mock
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import refhub_local as app
from refhub_clinical import DEFAULT_FIELDS,ValidationError,list_schemas,save_schema,delete_schema,save_evaluation,list_evaluations

class SchemaLifecycle0152(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
  patch=mock.patch.object(app,'SQLITE_DB',Path(self.tmp.name)/'library.sqlite3');patch.start();self.addCleanup(patch.stop)
  with app.storage_connect() as db:
   db.execute("INSERT INTO references_library(id,sequence,title,doi,data_json,changed_at) VALUES (?,?,?,?,?,?)",('r1',1,'Study','','{}','2026'))
 def make(self):return save_schema(app.storage_connect,{'name':'Custom','fields':DEFAULT_FIELDS+[{'key':'own_question','label':'Own question','type':'number','required':False}]})
 def assessment(self,identifier):return {'ref_id':'r1','schema_id':identifier,'evaluator':'Alice','values':{'inclusion':'Include','status':'Draft','rationale':'Relevant','own_question':4.5}}
 def test_unused_schema_deleted_completely(self):
  s=self.make();r=delete_schema(app.storage_connect,s['id']);self.assertEqual(r['action'],'deleted')
  self.assertEqual(list_schemas(app.storage_connect),[])
  with self.assertRaises(ValidationError):delete_schema(app.storage_connect,s['id'])
 def test_used_schema_archived_preserves_assessment_and_field_definition(self):
  s=self.make();a=save_evaluation(app.storage_connect,self.assessment(s['id']))
  self.assertEqual(delete_schema(app.storage_connect,s['id'])['action'],'archived')
  schema=list_schemas(app.storage_connect)[0]
  self.assertTrue(schema['archived'])
  self.assertTrue(any(f['key']=='own_question' for f in schema['fields']))
  self.assertEqual(list_evaluations(app.storage_connect)[0]['values']['own_question'],4.5)
  self.assertEqual(delete_schema(app.storage_connect,s['id'])['action'],'already_archived')
  with self.assertRaises(ValidationError):save_evaluation(app.storage_connect,self.assessment(s['id']))
  a['values']['own_question']=5.0
  self.assertEqual(save_evaluation(app.storage_connect,a)['values']['own_question'],5.0)
  with self.assertRaises(ValidationError):save_schema(app.storage_connect,{**s,'name':'Overwrite archived'})
 def test_migration_from_v4_preserves_data_and_creates_backup(self):
  s=self.make();save_evaluation(app.storage_connect,self.assessment(s['id']))
  with sqlite3.connect(app.SQLITE_DB) as db:
   db.execute('CREATE TABLE evaluation_schemas_old AS SELECT id,name,definition,created_at,updated_at FROM evaluation_schemas')
   db.execute('DROP TABLE evaluation_schemas')
   db.execute('ALTER TABLE evaluation_schemas_old RENAME TO evaluation_schemas')
   db.execute('PRAGMA user_version=4')
  schemas=list_schemas(app.storage_connect)
  self.assertEqual(schemas[0]['name'],'Custom')
  self.assertFalse(schemas[0]['archived'])
  self.assertEqual(len(list_evaluations(app.storage_connect)),1)
  backup=list((Path(self.tmp.name)/'Backups').glob('*.sqlite3'))
  self.assertEqual(len(backup),1)
  with sqlite3.connect(backup[0]) as db:
   self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],4)
   self.assertEqual(db.execute('PRAGMA integrity_check').fetchone()[0],'ok')
 def test_no_automatic_cascade_on_reference(self):
  s=self.make();save_evaluation(app.storage_connect,self.assessment(s['id']))
  delete_schema(app.storage_connect,s['id'])
  with app.storage_connect() as db:
   self.assertEqual(db.execute('SELECT title FROM references_library WHERE id=?',('r1',)).fetchone()[0],'Study')
   self.assertEqual(db.execute('SELECT count(*) FROM clinical_evaluations').fetchone()[0],1)

if __name__=='__main__':unittest.main()
