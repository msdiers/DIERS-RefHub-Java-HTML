"""Custom type metadata survives SQLite roundtrip with schema unchanged."""
import importlib.util, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('refhub_143',ROOT/'refhub_local.py')
M=importlib.util.module_from_spec(spec);spec.loader.exec_module(M)
class TypedPersistenceTests(unittest.TestCase):
 def test_typed_custom_data_roundtrip(self):
  with tempfile.TemporaryDirectory() as tmp:
   with patch.object(M,'DATA_DIR',Path(tmp)),patch.object(M,'SQLITE_DB',Path(tmp)/'RefHub_library.sqlite3'):
    r={'id':'stable','sequence':9,'title':'Beispiel','authors':'Müller, T.','customFields':{'Datum':'2026-11-27','Teilnehmende':'12.5','Geeignet':'Ja','Design':'RCT','Alt':'Text'},'customFieldTypes':{'Datum':{'type':'date','options':[]},'Teilnehmende':{'type':'number','options':[]},'Geeignet':{'type':'boolean','options':[]},'Design':{'type':'select','options':['RCT','Kohorte']}}}
    M.save_live_library({'refs':[r],'groups':[],'fieldTemplates':['Design'],'nextSequence':10},initialize=True)
    got=M.get_live_library()
    self.assertEqual(got['refs'][0],r)
    self.assertEqual(got['fieldTemplates'],['Design'])
    self.assertEqual(got['refs'][0]['customFieldTypes']['Design']['options'],['RCT','Kohorte'])
if __name__=='__main__':unittest.main()
