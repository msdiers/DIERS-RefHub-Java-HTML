import json
import os
import sqlite3
import sys
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest import mock

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import refhub_local as app
from refhub_clinical import DEFAULT_FIELDS,ValidationError,list_evaluations,list_schemas,save_evaluation,save_schema

class ClinicalEvaluationTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.patch=mock.patch.object(app,'SQLITE_DB',Path(self.tmp.name)/'test.sqlite3')
        self.patch.start();self.addCleanup(self.patch.stop)
        with app.storage_connect() as db:
            db.execute("INSERT INTO references_library(id,sequence,title,doi,data_json,changed_at) VALUES (?,?,?,?,?,?)",('ref-1',1,'Clinical paper','10.1000/test','{}','2026-01-01'))
    def schema(self):return save_schema(app.storage_connect,{'name':'Clinical appraisal','fields':DEFAULT_FIELDS})
    def entry(self,schema,evaluator):return {'ref_id':'ref-1','schema_id':schema['id'],'evaluator':evaluator,'values':{'inclusion':'Include','rationale':'Relevant','status':'Draft','evidence_level':'Manually assigned'}}
    def test_db_migration_and_defaults(self):
        with app.storage_connect() as db:
            self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],7)
        schema=self.schema();self.assertEqual(len(schema['fields']),8)
        self.assertEqual(len(list_schemas(app.storage_connect)),1)
    def test_two_independent_reviews(self):
        s=self.schema();a=save_evaluation(app.storage_connect,self.entry(s,'Reviewer A'))
        b=save_evaluation(app.storage_connect,self.entry(s,'Reviewer B'))
        self.assertNotEqual(a['id'],b['id'])
        self.assertEqual(len(list_evaluations(app.storage_connect,'ref-1')),2)
        a['values']['status']='Verified';save_evaluation(app.storage_connect,a)
        self.assertEqual(next(x for x in list_evaluations(app.storage_connect) if x['id']==b['id'])['values']['status'],'Draft')
    def test_unknown_reference_and_fields(self):
        s=self.schema();body=self.entry(s,'A');body['ref_id']='missing'
        with self.assertRaises(ValidationError):save_evaluation(app.storage_connect,body)
        body['ref_id']='ref-1';body['values']['automated_quality']='Excellent'
        with self.assertRaises(ValidationError):save_evaluation(app.storage_connect,body)
    def test_required_fields_and_no_automatic_inference(self):
        s=self.schema();body=self.entry(s,'A');body['values'].pop('rationale')
        with self.assertRaises(ValidationError):save_evaluation(app.storage_connect,body)
        body['values']['rationale']='Manually checked';saved=save_evaluation(app.storage_connect,body)
        self.assertEqual(saved['source'],'manual')
        self.assertIsNone(saved['values']['method_quality'])
    def test_schema_in_use_protected(self):
        s=self.schema();save_evaluation(app.storage_connect,self.entry(s,'A'))
        with self.assertRaises(ValidationError):save_schema(app.storage_connect,{**s,'name':'Overwrite'})
    def test_types_and_invalid_values(self):
        s=save_schema(app.storage_connect,{'name':'Mixed','fields':[
            {'key':'a','label':'A','type':'number','required':True},
            {'key':'b','label':'B','type':'date'},
            {'key':'c','label':'C','type':'boolean'},
            {'key':'d','label':'D','type':'choice','options':['Good','Poor']} ]})
        body={'ref_id':'ref-1','schema_id':s['id'],'evaluator':'Alice','values':{'a':4.5,'b':'2026-12-01','c':False,'d':'Good'}}
        self.assertEqual(save_evaluation(app.storage_connect,body)['values']['a'],4.5)
        body['values']['b']='2026-02-30'
        with self.assertRaises(ValidationError):save_evaluation(app.storage_connect,body)
        body['values']['b']='2026-12-01';body['values']['d']='Invalid'
        with self.assertRaises(ValidationError):save_evaluation(app.storage_connect,body)
    def test_existing_database_migration_preserves_references(self):
        with app.storage_connect() as db:
            db.execute('PRAGMA user_version=3')
            db.execute('DROP TABLE clinical_evaluations');db.execute('DROP TABLE evaluation_schemas')
        with app.storage_connect() as db:
            self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],7)
            self.assertEqual(db.execute("SELECT title FROM references_library WHERE id='ref-1'").fetchone()[0],'Clinical paper')
        self.assertTrue(list_schemas(app.storage_connect)==[])

if __name__=='__main__':unittest.main()
