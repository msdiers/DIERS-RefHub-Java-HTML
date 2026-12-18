"""Regression tests for retry, malformed upstream batches, and cursor resume."""
import importlib.util, json, unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from io import BytesIO
root=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('rh_resilience',root/'refhub_local.py')
mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod)
class Response:
 def __init__(self,data):self.data=data
 def __enter__(self):return self
 def __exit__(self,*args):return False
 def read(self,*args):return self.data
class Resilience(unittest.TestCase):
 def test_transient_502_then_success(self):
  payload={'hitCount':244,'resultList':{'result':[{'source':'MED','id':'1','title':'Test'}]},'nextCursorMark':'abc'}
  error=HTTPError('https://example.org',502,'Bad Gateway',None,BytesIO(b''))
  with patch.object(mod,'urlopen',side_effect=[error,Response(json.dumps(payload).encode())]) as fn,patch.object(mod.time,'sleep') as sleep:
   out=mod.europepmc_search('formetric AND DIERS',0,100,'*')
  self.assertEqual(out['total'],244);self.assertEqual(out['nextCursorMark'],'abc')
  self.assertEqual(fn.call_count,2);sleep.assert_called_once()
 def test_invalid_json_retried(self):
  payload={'hitCount':1,'resultList':{'result':[{'id':'1','title':'Test'}]}}
  with patch.object(mod,'urlopen',side_effect=[Response(b'<html>error</html>'),Response(json.dumps(payload).encode())]),patch.object(mod.time,'sleep'):
   self.assertEqual(mod.europepmc_search('test')['total'],1)
 def test_200_incomplete_retried(self):
  payload={'hitCount':1,'resultList':{'result':[{'id':'1','title':'Test'}]}}
  with patch.object(mod,'urlopen',side_effect=[Response(b'{"hitCount":1}'),Response(json.dumps(payload).encode())]),patch.object(mod.time,'sleep'):
   self.assertEqual(mod.europepmc_search('test')['total'],1)
 def test_cursor_forwarded_exactly(self):
  payload={'hitCount':244,'nextCursorMark':'CDE+==','resultList':{'result':[{'id':'101','title':'Test'}]}}
  with patch.object(mod,'europepmc_request',return_value=json.dumps(payload).encode()) as req:
   result=mod.europepmc_search('formetric AND DIERS',100,100,'ABC+==')
  self.assertEqual(req.call_args.args[0]['cursorMark'],'ABC+==')
  self.assertEqual(result['nextCursorMark'],'CDE+==')
 def test_no_retry_for_nontransient_error(self):
  err=HTTPError('https://example.org',404,'Not found',None,BytesIO(b''))
  with patch.object(mod,'urlopen',side_effect=err) as call,patch.object(mod.time,'sleep') as sleep:
   with self.assertRaises(HTTPError):mod.europepmc_request({'query':'x'})
  self.assertEqual(call.call_count,1);sleep.assert_not_called()
 def test_empty_batch_is_error(self):
  payload={'hitCount':244,'resultList':{'result':[]}}
  with patch.object(mod,'europepmc_request',return_value=json.dumps(payload).encode()):
   with self.assertRaisesRegex(ValueError,'leeren Ergebnisblock'):mod.europepmc_search('test',100,100,'ABC')
if __name__=='__main__':unittest.main()
