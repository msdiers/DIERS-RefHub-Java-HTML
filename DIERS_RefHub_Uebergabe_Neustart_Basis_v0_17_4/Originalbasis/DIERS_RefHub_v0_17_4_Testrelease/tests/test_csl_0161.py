import unittest, shutil, os, copy
from unittest.mock import patch
from refhub_word_live import render_document
from refhub_csl import to_csl, styles
A=dict(id='alpha-1',type='Journal Article',authors='Alba, Anna',year='2024',title='First title',journal='Journal',volume='2',issue='3',pages='10-20',doi='10.1000/a')
B=dict(A,id='bravo-2',title='Second title',doi='10.1000/b')
C=dict(id='charlie-3',type='Book Section',authors='Boris, Ben',year='2020',title='Chapter title',bookTitle='Book title',editors='Editor, Ed',publisher='Press',pages='1-4')
@unittest.skipUnless(shutil.which('pandoc'),'local Pandoc required')
class CSL(unittest.TestCase):
 def test_styles(self):
  for style in ('apa','vancouver','nature','elsevier-harvard'):
   with self.subTest(style=style):
    r=render_document([A,B,C],[A['id'],B['id']],style)
    self.assertEqual(r['count'],2);self.assertNotIn('Chapter title',r['bibliography']);self.assertEqual(len(r['citationClusters']),2)
 def test_disambiguation(self):
  r=render_document([A,B],[A['id'],B['id'],A['id']],'apa')
  c=[x['text'] for x in r['citationClusters']];self.assertIn('2024a',c[0]);self.assertIn('2024b',c[1]);self.assertEqual(c[0],c[2]);self.assertIn('2024a',r['bibliography'])
 def test_order_and_removal(self):
  r=render_document([A,B],[B['id'],A['id'],B['id']],'vancouver');self.assertEqual(r['orderedIds'],[B['id'],A['id']]);self.assertEqual([x['text'] for x in r['citationClusters']],['(1)','(2)','(1)'])
  r=render_document([A,B],[A['id']],'vancouver');self.assertEqual(r['orderedIds'],[A['id']]);self.assertEqual(r['citationClusters'][0]['text'],'(1)')
 def test_cluster(self):
  r=render_document([A,B],[[A['id'],B['id']]],'apa');self.assertEqual(len(r['citationClusters']),1);self.assertIn('2024a',r['citationClusters'][0]['text']);self.assertIn('2024b',r['citationClusters'][0]['text'])
 def test_types_and_rich_data(self):
  r=render_document([A,C],[A['id'],C['id']],'apa');self.assertIn('Book title',r['bibliography']);self.assertIn('10.1000/a',r['bibliography']);self.assertIn('Emph',str(r['bibliographyEntries']));self.assertEqual(to_csl(C)['container-title'],'Book title')
 def test_empty_invalid_missing(self):
  self.assertEqual(render_document([A],[],'apa')['bibliography'],'')
  for ids,style in [(['missing'],'apa'),([[]],'apa'),([A['id']],'../apa'),([A['id']],'made-up')]:
   with self.assertRaises(ValueError):render_document([A],ids,style)
 def test_dependency_failure(self):
  with patch.dict(os.environ,{'REFHUB_PANDOC':'/nonexistent/pandoc'}):
   with self.assertRaises(ValueError):render_document([A],[A['id']],'apa')
 def test_no_mutation(self):
  before=copy.deepcopy(A);render_document([A],[A['id']],'apa');self.assertEqual(A,before)
 def test_occurrence_format(self):
  r=render_document([A],[A['id'],A['id']],'nature');self.assertIn('Superscript',str(r['citationClusters'][0]['inlines']))
 def test_custom_local_style_and_locale(self):
  from pathlib import Path
  import tempfile,refhub_csl
  original=(refhub_csl.STYLE_DIR/'apa.csl').read_text(encoding='utf-8')
  with tempfile.TemporaryDirectory() as d:
   p=Path(d)/'journal-de.csl';p.write_text(original.replace('class="in-text"','class="in-text" default-locale="de-DE"',1),encoding='utf-8')
   with patch.object(refhub_csl,'STYLE_DIR',Path(d)):
    self.assertEqual(styles(),['journal-de'])
    r=render_document([dict(A,year='')],[A['id']],'journal-de');self.assertIn('o. J.',r['citationClusters'][0]['text'].replace('\xa0',' '))
    p.write_text('<!DOCTYPE style><style/>',encoding='utf-8')
    with self.assertRaises(ValueError):render_document([A],[A['id']],'journal-de')
 def test_date_and_structured_names(self):
  r=to_csl(dict(C,publicationDate='2024-02-01',authorsStructured=[{'family':'Müller','given':'Eva','prefix':'von'}]))
  self.assertEqual(r['issued']['date-parts'],[[2024,2,1]]);self.assertEqual(r['author'][0]['family'],'Müller');self.assertEqual(r['author'][0]['non-dropping-particle'],'von')
