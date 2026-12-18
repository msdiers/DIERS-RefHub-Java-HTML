import unittest
from unittest.mock import patch
import refhub_local as mod

DNB_XML='''<searchRetrieveResponse xmlns="http://www.loc.gov/zing/srw/">
<records><record><recordData>
<record xmlns="http://www.loc.gov/MARC21/slim">
<controlfield tag="001">1350747572</controlfield>
<datafield tag="100"><subfield code="a">Huthwelker, Janine</subfield></datafield>
<datafield tag="245"><subfield code="a">Referenzwerte für die dreidimensionale Haltungs- und Bewegungsanalyse gesunder Probanden basierend auf videorasterstereographisch erhobenen Wirbelsäulendaten während des Stehens und des Gehens auf einem Laufband</subfield></datafield>
<datafield tag="264"><subfield code="c">2024</subfield></datafield>
<datafield tag="502"><subfield code="a">Dissertation, Johannes Gutenberg-Universität Mainz, 2024</subfield><subfield code="c">Johannes Gutenberg-Universität Mainz</subfield></datafield>
</record></recordData></record></records></searchRetrieveResponse>'''

class DNBTests(unittest.TestCase):
 def test_parses_dissertation(self):
  entries=mod.metadata_dnb_sru_xml(DNB_XML)
  self.assertEqual(len(entries),1)
  rec,_=entries[0]
  self.assertEqual(rec['institution'],'Johannes Gutenberg-Universität Mainz')
  self.assertEqual(rec['year'],'2024')
  self.assertEqual(rec['url'],'https://d-nb.info/1350747572')
  self.assertEqual(rec['thesisType'],'Dissertation')
 def test_unsafe_xml_and_oversize(self):
  with self.assertRaises(ValueError):mod.metadata_dnb_sru_xml(' '*2_000_001)
 def test_thesis_search_adds_dnb_candidate(self):
  class Response:
   def __enter__(self):return self
   def __exit__(self,*args):pass
   def read(self,n):return DNB_XML.encode('utf8')
  def fake_json(u):return {'message':{'items':[]}} if 'crossref' in u else {'results':[]}
  with patch.object(mod,'enrich_get_json',side_effect=fake_json),patch.object(mod,'urlopen',return_value=Response()) as get:
   result=mod.metadata_comprehensive('Referenzwerte für die dreidimensionale Haltungs- und Bewegungsanalyse gesunder Probanden basierend auf videorasterstereographisch erhobenen Wirbelsäulendaten während des Stehens und des Gehens auf einem Laufband','2024','Huthwelker, Janine','','Thesis')
  self.assertEqual(result['providers'],['Crossref','OpenAlex','Deutsche Nationalbibliothek'])
  self.assertEqual(result['candidates'][0]['institution'],'Johannes Gutenberg-Universität Mainz')
  self.assertTrue(get.called)
 def test_wrong_author_is_rejected(self):
  class Response:
   def __enter__(self):return self
   def __exit__(self,*args):pass
   def read(self,n):return DNB_XML.encode()
  with patch.object(mod,'enrich_get_json',return_value={'message':{'items':[]},'results':[]}), patch.object(mod,'urlopen',return_value=Response()):
   result=mod.metadata_comprehensive('Referenzwerte für die dreidimensionale Haltungs- und Bewegungsanalyse gesunder Probanden basierend auf videorasterstereographisch erhobenen Wirbelsäulendaten während des Stehens und des Gehens auf einem Laufband','2024','Andere, Person','','Thesis')
  self.assertEqual(result['candidates'],[])

if __name__=='__main__':unittest.main()
