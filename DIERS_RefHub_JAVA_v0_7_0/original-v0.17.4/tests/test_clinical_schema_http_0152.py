"""Real local HTTP integration of safe schema lifecycle."""
import json,sys,tempfile,threading,unittest
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest import mock
from http.server import ThreadingHTTPServer
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import refhub_local as app
from refhub_clinical import DEFAULT_FIELDS
class ClinicalSchemaHttp0152(unittest.TestCase):
 def setUp(self):
  t=tempfile.TemporaryDirectory();self.addCleanup(t.cleanup)
  p=mock.patch.object(app,'SQLITE_DB',Path(t.name)/'refhub.sqlite3');p.start();self.addCleanup(p.stop)
  with app.storage_connect() as db:
   db.execute("INSERT INTO references_library VALUES (?,?,?,?,?,?)",('ref-1',1,'Clinical paper','','{}','2026'))
  server=ThreadingHTTPServer(('127.0.0.1',0),app.Handler)
  thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
  self.addCleanup(server.server_close);self.addCleanup(server.shutdown)
  self.base='http://127.0.0.1:'+str(server.server_port)
 def send(self,path,method='GET',payload=None,origin=None):
  data=json.dumps(payload).encode() if payload is not None else None
  headers={'Content-Type':'application/json'}
  if origin:headers['Origin']=origin
  request=Request(self.base+path,data=data,headers=headers,method=method)
  try:
   with urlopen(request,timeout=5) as response:return response.status,json.loads(response.read())
  except HTTPError as exc:return exc.code,json.loads(exc.read())
 def test_delete_unused_and_archive_used_then_reload(self):
  code,s=self.send('/api/evaluation/schemas','POST',{'name':'Custom','fields':DEFAULT_FIELDS});self.assertEqual(code,201)
  self.assertEqual(self.send('/api/evaluation/schemas/'+s['id'],'DELETE')[1]['action'],'deleted')
  self.assertEqual(self.send('/api/evaluation/schemas')[1]['schemas'],[])
  code,s=self.send('/api/evaluation/schemas','POST',{'name':'Clinical','fields':DEFAULT_FIELDS});self.assertEqual(code,201)
  code,a=self.send('/api/evaluation/assessments','POST',{'ref_id':'ref-1','schema_id':s['id'],'evaluator':'Alice','values':{'inclusion':'Include','status':'Draft','rationale':'Relevant'}})
  self.assertEqual(code,201)
  self.assertEqual(self.send('/api/evaluation/schemas/'+s['id'],'DELETE')[1]['action'],'archived')
  self.assertTrue(self.send('/api/evaluation/schemas')[1]['schemas'][0]['archived'])
  self.assertEqual(self.send('/api/evaluation/assessments')[1]['assessments'][0]['id'],a['id'])
  self.assertEqual(self.send('/api/evaluation/assessments','POST',{'ref_id':'ref-1','schema_id':s['id'],'evaluator':'Bob','values':{'inclusion':'Include','status':'Draft','rationale':'Relevant'}})[0],400)
  self.assertEqual(self.send('/api/evaluation/schemas/'+s['id'],'DELETE',origin='https://invalid.example')[0],403)
  self.assertEqual(self.send('/api/evaluation/schemas/not-found','DELETE')[0],404)
if __name__=='__main__':unittest.main()
