import json,sys,tempfile,threading,unittest
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest import mock
from http.server import ThreadingHTTPServer
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import refhub_local as app
from refhub_clinical import DEFAULT_FIELDS
class ClinicalHttpTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
  patch=mock.patch.object(app,'SQLITE_DB',Path(self.tmp.name)/'refhub.sqlite3');patch.start();self.addCleanup(patch.stop)
  with app.storage_connect() as db:
   db.execute("INSERT INTO references_library VALUES (?,?,?,?,?,?)",('ref-1',1,'Clinical paper','','{}','2026'))
  self.srv=ThreadingHTTPServer(('127.0.0.1',0),app.Handler)
  self.thread=threading.Thread(target=self.srv.serve_forever,daemon=True);self.thread.start()
  self.addCleanup(self.srv.server_close);self.addCleanup(self.srv.shutdown)
  self.base='http://127.0.0.1:'+str(self.srv.server_port)
 def request(self,path,payload=None,origin=None):
  data=json.dumps(payload).encode() if payload is not None else None
  req=Request(self.base+path,data=data,headers={'Content-Type':'application/json',**({'Origin':origin} if origin else {})})
  try:
   with urlopen(req,timeout=4) as resp:return resp.status,json.loads(resp.read())
  except HTTPError as exc:return exc.code,json.loads(exc.read())
 def test_roundtrip_bad_input_and_origin(self):
  self.assertEqual(self.request('/api/health')[1]['version'],'0.16.6')
  status,s=self.request('/api/evaluation/schemas',{'name':'Clinical appraisal','fields':DEFAULT_FIELDS});self.assertEqual(status,201)
  self.assertEqual(len(self.request('/api/evaluation/schemas')[1]['schemas']),1)
  a={'ref_id':'ref-1','schema_id':s['id'],'evaluator':'Alice','values':{'inclusion':'Include','status':'Draft','rationale':'Relevant'}}
  self.assertEqual(self.request('/api/evaluation/assessments',a)[0],201)
  a['evaluator']='Bob';self.assertEqual(self.request('/api/evaluation/assessments',a)[0],201)
  self.assertEqual(len(self.request('/api/evaluation/assessments?ref_id=ref-1')[1]['assessments']),2)
  self.assertEqual(self.request('/api/evaluation/assessments',{**a,'values':{'status':'Draft'}})[0],400)
  self.assertEqual(self.request('/api/evaluation/schemas',{'name':'Invalid','fields':[]})[0],400)
  self.assertEqual(self.request('/api/evaluation/schemas',{'name':'Blocked','fields':DEFAULT_FIELDS},origin='https://evil.example')[0],403)
if __name__=='__main__':unittest.main()
