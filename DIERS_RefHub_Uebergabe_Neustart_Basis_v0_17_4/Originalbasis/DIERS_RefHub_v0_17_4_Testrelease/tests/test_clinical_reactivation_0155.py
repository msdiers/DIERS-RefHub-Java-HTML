"""Safe clinical schema reactivation and live local HTTP API tests."""
import unittest, tempfile, json, threading, sys
from pathlib import Path
from unittest import mock
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from http.server import ThreadingHTTPServer
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import refhub_local as app
from refhub_clinical import DEFAULT_FIELDS,save_schema,save_evaluation,delete_schema,reactivate_schema,list_schemas,list_evaluations,ValidationError

class ClinicalReactivation0155(unittest.TestCase):
 def setUp(self):
  t=tempfile.TemporaryDirectory();self.addCleanup(t.cleanup)
  p=mock.patch.object(app,'SQLITE_DB',Path(t.name)/'refhub.sqlite3');p.start();self.addCleanup(p.stop)
  with app.storage_connect() as db:
   db.execute("INSERT INTO references_library VALUES (?,?,?,?,?,?)",('ref-1',1,'Clinical paper','','{}','2026'))
 def test_reactivation_preserves_historical_reviews_and_definition(self):
  s=save_schema(app.storage_connect,{'name':'Custom','fields':DEFAULT_FIELDS})
  a=save_evaluation(app.storage_connect,{'schema_id':s['id'],'ref_id':'ref-1','evaluator':'Alice','values':{'inclusion':'Include','status':'Draft','rationale':'Relevant'}})
  self.assertEqual(delete_schema(app.storage_connect,s['id'])['action'],'archived')
  with self.assertRaises(ValidationError):save_evaluation(app.storage_connect,{'schema_id':s['id'],'ref_id':'ref-1','evaluator':'Bob','values':{'inclusion':'Exclude','status':'Draft','rationale':'Unclear'}})
  before=list_evaluations(app.storage_connect)
  self.assertEqual(reactivate_schema(app.storage_connect,s['id'])['action'],'reactivated')
  self.assertEqual(reactivate_schema(app.storage_connect,s['id'])['action'],'already_active')
  self.assertFalse(list_schemas(app.storage_connect)[0]['archived'])
  self.assertEqual(list_schemas(app.storage_connect)[0]['fields'],DEFAULT_FIELDS)
  self.assertEqual(before,list_evaluations(app.storage_connect))
  b=save_evaluation(app.storage_connect,{'schema_id':s['id'],'ref_id':'ref-1','evaluator':'Bob','values':{'inclusion':'Exclude','status':'Draft','rationale':'Unclear'}})
  self.assertNotEqual(a['id'],b['id'])
  self.assertEqual(len(list_evaluations(app.storage_connect)),2)
  with self.assertRaises(ValidationError):save_schema(app.storage_connect,{**s,'name':'mutated schema'})
  with self.assertRaises(ValidationError):reactivate_schema(app.storage_connect,'not-found')
 def test_http_and_origin_guard(self):
  s=save_schema(app.storage_connect,{'name':'Test','fields':DEFAULT_FIELDS})
  save_evaluation(app.storage_connect,{'schema_id':s['id'],'ref_id':'ref-1','evaluator':'A','values':{'inclusion':'Include','status':'Draft','rationale':'test'}})
  delete_schema(app.storage_connect,s['id'])
  server=ThreadingHTTPServer(('127.0.0.1',0),app.Handler)
  th=threading.Thread(target=server.serve_forever,daemon=True);th.start()
  self.addCleanup(server.server_close);self.addCleanup(server.shutdown)
  url=f'http://127.0.0.1:{server.server_port}/api/evaluation/schemas/{s["id"]}/reactivate'
  def call(origin=None):
   headers={'Content-Type':'application/json'}
   if origin:headers['Origin']=origin
   request=Request(url,data=b'{}',headers=headers,method='POST')
   try:
    with urlopen(request,timeout=5) as resp:return resp.status,json.load(resp)
   except HTTPError as ex:return ex.code,json.load(ex)
  self.assertEqual(call('https://untrusted.example')[0],403)
  self.assertTrue(list_schemas(app.storage_connect)[0]['archived'])
  self.assertEqual(call()[1]['action'],'reactivated')
  self.assertFalse(list_schemas(app.storage_connect)[0]['archived'])
if __name__=='__main__':unittest.main()
