"""Bibliographic completeness independent from APA 7 or DOI; mocked provider responses."""
import os, sys, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import refhub_local as app

BOOK='Orthopädische Biomechanik'
CHAPTER='Visualization of the relative asymmetry of back shape as a tool for scoliosis assessment'
THESIS='Referenzwerte für die dreidimensionale Haltungs-und Bewegungsanalyse gesunder Probanden'

class ComprehensiveMetadataTests(unittest.TestCase):
 def test_book_without_doi_preserves_isbn_candidates_and_book_fields(self):
  data=[{'message':{'items':[]}}, {'results':[]}, {'docs':[{'title':BOOK,'author_name':['Peter Brinckmann','Wolfgang Frobin','Gunnar Leivseth'],'first_publish_year':2000,'publisher':['Georg Thieme Verlag'],'isbn':['978-1','978-2'],'edition_count':3,'edition_key':['OL123M','OL456M'],'key':'/works/OL123W'}]}]
  with patch.object(app,'enrich_get_json',side_effect=data):
   result=app.metadata_comprehensive(BOOK,'2000','Brinckmann, Peter','','Book')
  c=result['candidates'][0]
  self.assertEqual(c['publisher'],'Georg Thieme Verlag')
  self.assertEqual(c['isbn'],'')  # never invent a unique edition ISBN
  self.assertEqual(c['metadataExtra']['openLibraryEditionKeys'],['OL123M','OL456M'])
  self.assertEqual(c['metadataExtra']['isbnCandidates'],['978-1','978-2'])
  self.assertIn('Open Library',c['metadataExtra'])
 def test_crossref_book_chapter_editors_isbn_pages(self):
  raw={'type':'book-chapter','DOI':'10.1000/chapter','title':[CHAPTER], 'author':[{'family':'Merolli','given':'A.'}],
      'published':{'date-parts':[[1992]]},'container-title':['Surface Topography and Spinal Deformity VI'],
      'editor':[{'family':'Alberti','given':'A.'},{'family':'Drerup','given':'B.'}], 'page':'110-115',
      'publisher':'Gustav Fischer Verlag', 'ISBN':['97800000001'],'language':'en', 'subject':['spine','topography']}
  a=app.metadata_crossref(raw)
  self.assertEqual(a['bookTitle'],'Surface Topography and Spinal Deformity VI')
  self.assertEqual(a['editors'],'Alberti, A.; Drerup, B.')
  self.assertEqual(a['pages'],'110-115')
  self.assertEqual(a['isbn'],'97800000001')
  self.assertEqual(a['keywords'],'spine; topography')
 def test_thesis_search_without_doi_returns_metadata(self):
  data=[{'message':{'items':[]}}, {'results':[{'display_name':THESIS,'publication_year':2024,
      'authorships':[{'author':{'display_name':'J Huthwelker'}}],
      'primary_location':{'landing_page_url':'https://example.edu/repository'},
      'type':'dissertation','language':'de'}]}]
  with patch.object(app,'enrich_get_json',side_effect=data):
   result=app.metadata_comprehensive(THESIS,'2024','Huthwelker, J','','Thesis')
  self.assertEqual(len(result['candidates']),1)
  self.assertEqual(result['candidates'][0]['doi'],'')
  self.assertEqual(result['candidates'][0]['language'],'de')
 def test_wrong_first_author_does_not_match(self):
  data=[{'message':{'items':[]}}, {'results':[]}, {'docs':[{'title':BOOK,'author_name':['Different Name'],'first_publish_year':2000}]}]
  with patch.object(app,'enrich_get_json',side_effect=data):
   result=app.metadata_comprehensive(BOOK,'2000','Brinckmann, Peter','','Book')
  self.assertFalse(result['candidates'])
 def test_existing_doi_uses_catalog_too_for_books(self):
  doi='10.1000/book'; book={'type':'book','DOI':doi,'title':[BOOK],'author':[{'family':'Brinckmann','given':'Peter'}],
        'published':{'date-parts':[[2000]]}, 'publisher':'Georg Thieme','ISBN':['1234']}
  oa={'doi':'https://doi.org/'+doi,'display_name':BOOK,'publication_year':2000}
  lib={'docs':[{'title':BOOK,'author_name':['Peter Brinckmann'],'first_publish_year':2000,'isbn':['1234'],'publisher':['Georg Thieme']} ]}
  with patch.object(app,'enrich_get_json',side_effect=[{'message':book},oa,lib]) as mocked:
   result=app.metadata_comprehensive(BOOK,'2000','Brinckmann, Peter',doi,'Book')
  self.assertEqual(mocked.call_count,3)
  self.assertTrue(any(x['source']=='Open Library' for x in result['candidates']))
 def test_merges_crossref_and_openalex_when_doi_is_identical(self):
  doi='10.5555/example'; title='Clinical biomechanics and spinal measurement'
  cr={'type':'journal-article','DOI':doi,'title':[title], 'author':[{'family':'Miller','given':'A'}], 'published':{'date-parts':[[2024]]}, 'publisher':'Example Publisher'}
  oa={'doi':'https://doi.org/'+doi,'display_name':title,'publication_year':2024,'language':'en','authorships':[{'author':{'display_name':'A Miller'}}]}
  with patch.object(app,'enrich_get_json',side_effect=[{'message':cr},oa]):
   found=app.metadata_comprehensive(title,'2024','Miller, A',doi,'Journal Article')['candidates']
  self.assertEqual(len(found),1)
  self.assertEqual(found[0]['language'],'en')
  self.assertEqual(found[0]['publisher'],'Example Publisher')
  self.assertIn('Crossref',found[0]['metadataExtra'])
  self.assertIn('OpenAlex',found[0]['metadataExtra'])
 def test_input_guard(self):
  with self.assertRaises(ValueError):app.metadata_comprehensive(title='x'*600)
  with self.assertRaises(ValueError):app.metadata_comprehensive(title='',doi='bad')

if __name__=='__main__':unittest.main()
