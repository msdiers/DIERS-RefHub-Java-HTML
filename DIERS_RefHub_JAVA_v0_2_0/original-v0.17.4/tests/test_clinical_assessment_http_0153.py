"""True local HTTP delete endpoint and security checks."""
import json,sys,tempfile,threading,unittest
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from unittest import mock
from http.server import ThreadingHTTPServer
ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))
import refhub_local as app
from refhub_clinical import DEFAULT_FIELDS
class HttpDelete0153(unittest.TestCase):
 def setUp(self):
  t=tempfile.TemporaryDirectory();self.addCleanup(t.cleanup)
  p=mock.patch.object(app,'SQLITE_DB',Path(t.name)/'library.sqlite3');p.start();self.addCleanup(p.stop)
  with app.storage_connect() as db:db.execute("INSERT INTO references_library VALUES (?,?,?,?,?,?)",('r1',1,'Study','','{}','2026'))
  self.server=ThreadingHTTPServer(('127.0.0.1',0),app.Handler);thread=threading.Thread(target=self.server.serve_forever,daemon=True);thread.start();self.addCleanup(self.server.server_close);self.addCleanup(self.server.shutdown)
  self.url='http://127.0.0.1:'+str(self.server.server_port)
 def req(self,path,method='GET',data=None,origin=None):
  headers={'Content-Type':'application/json'}
  if origin:headers['Origin']=origin
  request=Request(self.url+path,data=json.dumps(data).encode() if data is not None else None,headers=headers,method=method)
  try:
   with urlopen(request,timeout=5) as res:return res.status,json.loads(res.read())
  except HTTPError as exc:return exc.code,json.loads(exc.read())
 def test_delete_and_restricted_audit(self):
  _,s=self.req('/api/evaluation/schemas','POST',{'name':'Clinical','fields':DEFAULT_FIELDS})
  _,a=self.req('/api/evaluation/assessments','POST',{'ref_id':'r1','schema_id':s['id'],'evaluator':'Alice','values':{'inclusion':'Include','status':'Draft','rationale':'Relevant'}})
  self.assertEqual(self.req('/api/evaluation/assessments/'+a['id'],'DELETE',origin='https://evil.example')[0],403)
  self.assertEqual(len(self.req('/api/evaluation/assessments')[1]['assessments']),1)
  self.assertEqual(self.req('/api/evaluation/assessments/'+a['id'],'DELETE')[1]['action'],'deleted')
  self.assertEqual(self.req('/api/evaluation/assessments/'+a['id'],'DELETE')[0],404)
  self.assertEqual(len(self.req('/api/evaluation/assessments')[1]['assessments']),0)
  audit=self.req('/api/evaluation/audit')[1]['events']
  self.assertEqual(audit[0]['snapshot']['id'],a['id'])
  self.assertEqual(self.req('/api/evaluation/audit',origin='https://evil.example')[0],403)
if __name__=='__main__':unittest.main()
