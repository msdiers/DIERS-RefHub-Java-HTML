import unittest, pathlib, importlib.util, tempfile, time
from unittest.mock import patch
from urllib.error import HTTPError
ROOT=pathlib.Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('ft_download_124',ROOT/'refhub_local.py')
M=importlib.util.module_from_spec(spec);spec.loader.exec_module(M)
class Response:
 def __init__(self,b,headers=None,status=200):self.b=b;self.headers=headers or {'Content-Type':'application/pdf'};self.status=status
 def __enter__(self):return self
 def __exit__(self,*args):return False
 def read(self,n):return self.b[:n]
class Opener:
 def __init__(self,response):self.response=response
 def open(self,request,timeout):return self.response
class TestDownload(unittest.TestCase):
 def test_valid_pdf(self):
  with patch.object(M,'ft_public_host',return_value=True),patch.object(M,'build_opener',return_value=Opener(Response(b'%PDF-1.7\nbody\n%%EOF'))):
   self.assertEqual(M.ft_fetch_pdf('https://publisher.example.org/article/galley'),b'%PDF-1.7\nbody\n%%EOF')
 def test_html_not_pdf(self):
  with patch.object(M,'ft_public_host',return_value=True),patch.object(M,'build_opener',return_value=Opener(Response(b'<html>login</html>',{'Content-Type':'text/html'}))):
   with self.assertRaisesRegex(ValueError,'HTML-Seite|Endmarkierung'):M.ft_fetch_pdf('https://publisher.example.org/galley')
 def test_truncated_pdf(self):
  with patch.object(M,'ft_public_host',return_value=True),patch.object(M,'build_opener',return_value=Opener(Response(b'%PDF-1.7\nbroken'))):
   with self.assertRaisesRegex(ValueError,'HTML-Seite|Endmarkierung'):M.ft_fetch_pdf('https://publisher.example.org/galley')
 def test_private_host_rejected(self):
  with self.assertRaisesRegex(ValueError,'Unsichere'):M.ft_fetch_pdf('http://127.0.0.1/internal')
 def test_oversize_rejected(self):
  with patch.object(M,'ft_public_host',return_value=True),patch.object(M,'build_opener',return_value=Opener(Response(b'%PDF-1.7\n%%EOF',{'Content-Length':str(31*1024*1024)}))):
   with self.assertRaisesRegex(ValueError,'30 MB'):M.ft_fetch_pdf('https://publisher.example.org/p.pdf')
 def test_token_required_and_ttl(self):
  with self.assertRaises(ValueError):M.ft_save_download('r1','not-a-token')
  token='a'*32
  with patch.dict(M.FT_DOWNLOAD_TOKENS,{token:{'created':time.monotonic()-1801,'url':'https://publisher.example.org/a.pdf','doi':'10.1/a'}}):
   with self.assertRaisesRegex(ValueError,'abgelaufen'):M.ft_save_download('r1',token)
 def test_download_bound_to_bibliographic_doi_and_dedupe(self):
  with tempfile.TemporaryDirectory() as d:
   path=pathlib.Path(d)
   with patch.object(M,'DATA_DIR',path),patch.object(M,'SQLITE_DB',path/'database.sqlite3'),patch.object(M,'PDF_BASE',path/'pdfs'),patch.object(M,'PDF_INDEX',path/'index.json'):
    with M.storage_connect() as db:pass
    with M.storage_connect() as db:
     db.execute("INSERT INTO references_library(id,sequence,title,doi,data_json,changed_at) VALUES (?,?,?,?,?,?)",('r1',7,'Test','10.1234/test','{"authors":"Muster, A.","year":"2026"}','now'))
     db.commit()
    token='b'*32
    with patch.dict(M.FT_DOWNLOAD_TOKENS,{token:{'created':time.monotonic(),'url':'https://publisher.example.org/p.pdf','doi':'10.1234/test'}}),patch.object(M,'ft_fetch_pdf',return_value=b'%PDF-1.7\ncontent\n%%EOF') as network:
     first=M.ft_save_download('r1',token)
     self.assertEqual(first['filename'],'7-Muster-2026.pdf')
     self.assertFalse(first['already_present'])
     second=M.ft_save_download('r1',token)
     self.assertTrue(second['already_present'])
     self.assertEqual(len(M.load_pdf_index()['r1']),1)
     network.assert_called()
    with M.storage_connect() as db:db.execute("UPDATE references_library SET doi='10.1234/changed' WHERE id='r1'");db.commit()
    with patch.dict(M.FT_DOWNLOAD_TOKENS,{token:{'created':time.monotonic(),'url':'https://publisher.example.org/p.pdf','doi':'10.1234/test'}}):
     with self.assertRaisesRegex(ValueError,'geändert'):M.ft_save_download('r1',token)
