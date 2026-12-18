"""Combination-group API and migration regression; isolated temporary DB."""
import importlib.util,json,sqlite3,tempfile,threading,unittest
from pathlib import Path
from http.server import ThreadingHTTPServer
from urllib.request import Request,urlopen
from urllib.error import HTTPError
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('combination_local',ROOT/'refhub_local.py')
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class CombinationTests(unittest.TestCase):
 def setUp(self):
  tmp=tempfile.TemporaryDirectory();self.addCleanup(tmp.cleanup);root=Path(tmp.name)
  for name,value in [('SQLITE_DB',root/'RefHub_library.sqlite3'),('PDF_BASE',root/'RefHub_PDFs'),('PDF_INDEX',root/'RefHub_PDFs_index.json')]:setattr(m,name,value)
  self.server=ThreadingHTTPServer(('127.0.0.1',0),m.Handler);m.PORT=self.server.server_port
  self.addCleanup(self.server.server_close)
  worker=threading.Thread(target=self.server.serve_forever,daemon=True);worker.start();self.addCleanup(self.server.shutdown)
  self.base=f'http://127.0.0.1:{m.PORT}'
  self.call('/api/library/initialize',{'refs':[{'id':'ref-a','sequence':1,'title':'A','year':2024,'group':['G1']}],'groups':['G1','G2'],'nextSequence':2},'POST')
  self.call('/api/smart-groups',{'id':'sg-one','name':'Recent','definition':{'logic':'AND','rules':[{'field':'year','op':'after','value':'2020','negate':False}]}},'POST')
 def call(self,path,body=None,method='GET'):
  data=None if body is None else json.dumps(body).encode()
  request=Request(self.base+path,data=data,method=method,headers={'Content-Type':'application/json'} if data else {})
  with urlopen(request,timeout=5) as response:return json.loads(response.read())
 def combo(self,operation='UNION',sources=None):
  return {'id':'cg-one','name':'Combined','definition':{'operation':operation,'sources':sources or [{'type':'manual','id':'G1'},{'type':'smart','id':'sg-one'}]}}
 def test_create_update_delete_and_sqlite_persistence(self):
  self.assertEqual(self.call('/api/combination-groups')['groups'],[])
  original=self.combo();self.call('/api/combination-groups',original,'POST')
  self.assertEqual(self.call('/api/combination-groups')['groups'],[original])
  changed=self.combo('DIFFERENCE');self.call('/api/combination-groups',changed,'POST')
  self.assertEqual(self.call('/api/combination-groups')['groups'],[changed])
  with sqlite3.connect(m.SQLITE_DB) as db:
   self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],7)
   self.assertEqual(db.execute('SELECT COUNT(*) FROM combination_groups').fetchone()[0],1)
  self.assertTrue(self.call('/api/combination-groups/cg-one',method='DELETE')['deleted'])
  self.assertEqual(self.call('/api/combination-groups')['groups'],[])
 def test_invalid_references_duplicates_and_operations(self):
  for invalid in [self.combo('INVALID'),self.combo(sources=[{'type':'manual','id':'G1'},{'type':'manual','id':'G1'}]),self.combo(sources=[{'type':'manual','id':'G1'},{'type':'smart','id':'missing'}])]:
   with self.assertRaises(HTTPError) as cm:self.call('/api/combination-groups',invalid,'POST')
   self.assertEqual(cm.exception.code,400)
  self.call('/api/combination-groups',self.combo(),'POST')
  duplicate=self.combo();duplicate['id']='cg-two'
  with self.assertRaises(HTTPError) as cm:self.call('/api/combination-groups',duplicate,'POST')
  self.assertEqual(cm.exception.code,400)
 def test_smart_source_cannot_be_deleted_silently(self):
  self.call('/api/combination-groups',self.combo(),'POST')
  with self.assertRaises(HTTPError) as cm:self.call('/api/smart-groups/sg-one',method='DELETE')
  self.assertEqual(cm.exception.code,409)
  self.assertEqual(len(self.call('/api/combination-groups')['groups']),1)
 def test_preserves_references_and_groups(self):
  self.call('/api/combination-groups',self.combo(),'POST')
  data=self.call('/api/library')
  self.assertEqual(data['refs'][0]['title'],'A')
  self.assertEqual(data['groups'],['G1','G2'])
  self.assertEqual(self.call('/api/smart-groups')['groups'][0]['name'],'Recent')
 def test_migrate_v2_maintains_smart_groups(self):
  with sqlite3.connect(m.SQLITE_DB) as db:
   db.execute('DROP TABLE combination_groups');db.execute('PRAGMA user_version=2');db.commit()
  self.assertEqual(self.call('/api/combination-groups')['groups'],[])
  self.assertEqual(self.call('/api/smart-groups')['groups'][0]['name'],'Recent')
  with sqlite3.connect(m.SQLITE_DB) as db:self.assertEqual(db.execute('PRAGMA user_version').fetchone()[0],7)
 def test_root_html_and_version(self):
  with urlopen(self.base+'/',timeout=5) as response: content=response.read().decode('utf-8')
  self.assertIn('PROTOTYP v0.16.6',content)
  self.assertEqual(self.call('/api/health')['version'],'0.16.6')
if __name__=='__main__':unittest.main()
