"""Europe PMC query + normalization unit and HTTP tests without network."""
import importlib.util, json, unittest, threading
from pathlib import Path
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from urllib.request import urlopen
root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('rh_europepmc',root/'refhub_local.py');mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
ENTRY={'id':'3456','source':'MED','pmid':'3456','pmcid':'PMC123','doi':'10.1000/sample','title':'Gait &amp; posture', 'authorString':'Doe J, Roe F', 'pubYear':'2025','journalTitle':'Clinical Journal','pageInfo':'A01','abstractText':'<h4>Purpose</h4><p>Check &amp; validate</p>','pubTypeList':{'pubType':['Review']},'journalInfo':{'journalIssueId':'123456','volume':'5','issue':'2','journal':{'title':'Clinical Journal'}}}
class EuropeTests(unittest.TestCase):
 def test_normalize_abstract_review_metadata(self):
  r=mod.europepmc_normalize(ENTRY)
  self.assertEqual(r['title'],'Gait & posture');self.assertEqual(r['abstract'],'Purpose Check & validate')
  self.assertEqual(r['type'],'Review');self.assertEqual(r['volume'],'5');self.assertEqual(r['issue'],'2')
  self.assertEqual(r['pmcid'],'PMC123');self.assertEqual(r['doi'],'10.1000/sample')
 def test_realistic_journal_info_no_crash(self):
  r=mod.europepmc_normalize({'id':'42','source':'MED','title':'Test','journalInfo':{'journalIssueId':'98765','volume':'12','issue':'3','journal':{'title':'Clinical Medicine'}}})
  self.assertEqual(r['volume'],'12');self.assertEqual(r['issue'],'3');self.assertEqual(r['journal'],'Clinical Medicine')
 def test_http_parser_error_produces_json(self):
  from urllib.error import HTTPError
  srv=ThreadingHTTPServer(('127.0.0.1',0),mod.Handler);mod.PORT=srv.server_port
  t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
  try:
   with patch.object(mod,'europepmc_search',side_effect=TypeError('fixture')):
    with self.assertRaises(HTTPError) as caught:urlopen(f'http://127.0.0.1:{srv.server_port}/api/europepmc/search?term=gait')
    self.assertEqual(caught.exception.code,500)
    self.assertIn('error',json.loads(caught.exception.read()))
  finally:srv.shutdown();srv.server_close()
 def test_missing_identifiers_remain_empty(self):
  r=mod.europepmc_normalize({'source':'PPR','id':'PRE123','title':'Preprint'})
  self.assertEqual(r['doi'],'');self.assertEqual(r['pmid'],'');self.assertIn('PPR/PRE123',r['url'])
 def test_search_api_paging_and_query(self):
  payload={'hitCount':85,'resultList':{'result':[ENTRY]}}
  with patch.object(mod,'europepmc_request',return_value=json.dumps(payload).encode()) as fn:
   out=mod.europepmc_search('gait AND posture',start=20,page_size=20)
  self.assertEqual(out['total'],85);self.assertEqual(out['results'][0]['pmid'],'3456')
  self.assertEqual(fn.call_args.args[0]['page'],2)
 def test_limits(self):
  for query,start,size in [('',0,100),('x'*601,0,100),('gait',1,100),('gait',1000,100),('gait',0,200)]:
   with self.assertRaises(ValueError):mod.europepmc_search(query,start,size)
 def test_http_routing(self):
  srv=ThreadingHTTPServer(('127.0.0.1',0),mod.Handler);mod.PORT=srv.server_port
  t=threading.Thread(target=srv.serve_forever,daemon=True);t.start()
  try:
   with patch.object(mod,'europepmc_search',return_value={'total':1,'retstart':0,'results':[{'title':'Sample'}]}) as fn:
    with urlopen(f'http://127.0.0.1:{srv.server_port}/api/europepmc/search?term=gait') as response:obj=json.load(response)
   self.assertEqual(obj['results'][0]['title'],'Sample');self.assertEqual(fn.call_args.args[0],'gait')
   with urlopen(f'http://127.0.0.1:{srv.server_port}/') as response:html=response.read().decode()
   self.assertIn('PROTOTYP v0.16.6',html)
  finally:srv.shutdown();srv.server_close()
if __name__=='__main__':unittest.main()
