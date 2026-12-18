import os,tempfile,sys,importlib.util,unittest,zipfile,io,hashlib,re,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class CloseoutTests(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.temp=tempfile.TemporaryDirectory()
  os.environ['REFHUB_DATA_DIR']=cls.temp.name
  sys.path.insert(0,str(ROOT))
  spec=importlib.util.spec_from_file_location('refhub_01417',ROOT/'refhub_local.py')
  cls.m=importlib.util.module_from_spec(spec);spec.loader.exec_module(cls.m)
 @classmethod
 def tearDownClass(cls):
  cls.temp.cleanup()
 def test_format_profiles_accept_custom_field_order_and_reject_bad(self):
  valid={'id':'profile-abc','name':'Clinical List','mode':'fields','scope':'all','fields':['title'],'outputFormat':'txt','outputName':'Clinical Research','templateId':'default', 'formatRules':{'fields':['title','custom:Study Design','year'],'separator':' | ','recordSeparator':'\n','missing':'omit','authorStyle':'first','sort':'year','numbered':False}}
  self.m.workspace_validate('profiles',[valid]);self.m.workspace_save('profiles',[valid]);self.assertEqual(self.m.workspace_read()['profiles'][0]['formatRules']['sort'],'year')
  for key,val in [('sort','bad'),('fields',['title','unknown']),('missing','silently-guess')]:
   bad=json.loads(json.dumps(valid));bad['formatRules'][key]=val
   with self.assertRaises(ValueError):self.m.workspace_save('profiles',[bad])
   self.assertEqual(self.m.workspace_read()['profiles'][0]['name'],'Clinical List')
  bad={**valid,'outputName':'../../bad'}
  with self.assertRaises(ValueError):self.m.workspace_save('profiles',[bad])
 def template_bytes(self):
  raw=(ROOT/'ExportTemplate.dotx').read_bytes();out=io.BytesIO()
  with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as w:
   for item in z.infolist():
    data=z.read(item.filename)
    if item.filename=='word/document.xml':
     data=data.replace(b'<w:sectPr',b'<w:p><w:r><w:t>REFHUB_REFERENCES</w:t></w:r></w:p><w:sectPr',1)
    w.writestr(item,data)
  return out.getvalue()
 def test_word_custom_template_keeps_existing_content_and_original(self):
  orig=(ROOT/'ExportTemplate.dotx').read_bytes();before=hashlib.sha256(orig).hexdigest()
  data=self.template_bytes();result=self.m.import_template(data);tid=result['id'];self.assertIn(tid,[x['id'] for x in self.m.list_word_templates()]);tpath=self.m.template_path(tid)
  from refhub_word_export import make_docx
  output=make_docx(tpath,{'entries':[{'html':'Smith (2026). <i>Test.</i>'}],'subtitle':''})
  with zipfile.ZipFile(io.BytesIO(output)) as z:
   doc=z.read('word/document.xml').decode('utf8');self.assertIn('Smith (2026)',doc);self.assertNotIn('REFHUB_REFERENCES',doc)
   self.assertIn(b'document.main+xml',z.read('[Content_Types].xml'))
  self.assertEqual(hashlib.sha256((ROOT/'ExportTemplate.dotx').read_bytes()).hexdigest(),before)
  self.assertEqual(hashlib.sha256(tpath.read_bytes()).hexdigest(),hashlib.sha256(data).hexdigest())
  with self.assertRaises(ValueError):self.m.template_path('../../etc/passwd')
 def test_bad_dotx_rejected(self):
  for data in [b'<html>not a dotx</html>'*10,b'abc'*200]:
   with self.assertRaises(ValueError):self.m.import_template(data)
  with self.assertRaises(ValueError):self.m.import_template(b'X'*5_000_001)
if __name__=='__main__':unittest.main()
