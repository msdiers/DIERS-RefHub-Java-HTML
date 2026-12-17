import unittest,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import refhub_local as ref

class AuthorMetadataTests(unittest.TestCase):
    def test_crossref_structured_author_and_orcid(self):
        record=ref.metadata_crossref({'title':['Example Article'],'author':[{'given':'Thomas','family':'Müller','ORCID':'https://orcid.org/0000-0002-1825-0097'},{'given':'Anna','family':'Schmidt','ORCID':'0000-0002-1825-0098'}]})
        self.assertEqual(record['authorsStructured'][0],{'family':'Müller','given':'Thomas','prefix':'','suffix':'','orcid':'0000-0002-1825-0097'})
        self.assertEqual(record['authorsStructured'][1]['orcid'],'')
    def test_organizations_are_not_misclassified(self):
        record=ref.metadata_crossref({'title':['Test'],'author':[{'name':'Example Research Institute'}]})
        self.assertEqual(record['authorsStructured'],[])
    def test_openalex_requires_structural_crossref_anchor(self):
        record=ref.metadata_openalex({'display_name':'Example','authorships':[{'author':{'display_name':'Thomas Müller','orcid':'https://orcid.org/0000-0002-1825-0097'}}]})
        self.assertNotIn('authorsStructured',record)
        self.assertEqual(record['authorOrcidMatches'][0]['orcid'],'0000-0002-1825-0097')
    def test_orcid_checksum(self):
        self.assertEqual(ref.metadata_orcid('0000-0002-1825-0097'),'0000-0002-1825-0097')
        self.assertFalse(ref.metadata_orcid('0000-0002-1825-0098'))

if __name__=='__main__':unittest.main()
