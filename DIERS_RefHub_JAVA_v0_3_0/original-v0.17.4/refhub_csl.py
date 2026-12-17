"""Local CSL processing via Pandoc citeproc (external optional executable)."""
import json, os, re, shutil, subprocess
from pathlib import Path
import xml.etree.ElementTree as ET

STYLE_DIR = Path(__file__).resolve().parent / 'Word_Integration' / 'styles'
USER_STYLE_DIR = None
NS = '{http://purl.org/net/xbiblio/csl}'
TYPES = dict(zip(['Journal Article','Book','Book Section','Thesis','Web Page','Report','Conference Paper','Preprint','Dataset','Standard','Patent','Generic'],['article-journal','book','chapter','thesis','webpage','report','paper-conference','article','dataset','standard','patent','document']))

def styles():
    paths=list(STYLE_DIR.glob('*.csl'))
    if USER_STYLE_DIR is not None: paths+=list(USER_STYLE_DIR.glob('custom-*.csl'))
    return sorted({p.stem for p in paths if re.fullmatch(r'[a-zA-Z0-9_-]+',p.stem)})

def names(raw, structured=None):
    if structured:
        return [{k:str(v) for k,v in {'family':a.get('family'),'given':a.get('given'),'literal':a.get('literal'),'suffix':a.get('suffix'),'non-dropping-particle':a.get('prefix')}.items() if v} for a in structured if isinstance(a,dict)]
    if isinstance(raw,list):
        return names('',raw) if all(isinstance(a,dict) for a in raw) else names(';'.join(map(str,raw)))
    out=[]
    for a in re.split(r';|\n',str(raw or '')):
        a=a.strip()
        if a:
            parts=a.split(',',1)
            out.append({'family':parts[0].strip(),'given':parts[1].strip()} if len(parts)==2 else {'literal':a})
    return out

def to_csl(r):
    out={'id':r['id'],'type':TYPES.get(r.get('type'),'article-journal' if r.get('journal') else 'document')}
    for k,v in {'title':'title','journal':'container-title','volume':'volume','issue':'issue','pages':'page','articleNumber':'article-number','doi':'DOI','isbn':'ISBN','issn':'ISSN','publisher':'publisher','url':'URL','language':'language','edition':'edition','patentNumber':'number','patentCountry':'jurisdiction','place':'publisher-place'}.items():
        if r.get(k):out[v]=str(r[k])
    for k,v in {'journalAbbr':'container-title-short','shortTitle':'title-short','series':'collection-title','seriesNumber':'collection-number','thesisType':'genre','conferenceName':'event-title','conferenceLocation':'event-place','datasetVersion':'version','reportNumber':'number','standardNumber':'number'}.items():
        if r.get(k):out[v]=str(r[k])
    if r.get('institution') and not out.get('publisher'):out['publisher']=str(r['institution'])
    if r.get('standardBody') and not out.get('publisher'):out['publisher']=str(r['standardBody'])
    if r.get('website') and out['type']=='webpage':out['container-title']=str(r['website'])
    if r.get('bookTitle'):out['container-title' if out['type']=='chapter' else 'collection-title']=str(r['bookTitle'])
    for k,raw,structured in [('author',r.get('authors'),r.get('authorsStructured')),('editor',r.get('editors'),None)]:
        a=names(raw,structured)
        if a:out[k]=a
    for value in (r.get('publicationDate'),r.get('year')):
        if re.fullmatch(r'\d{4}(?:-\d{2}){0,2}',str(value or '')):
            out['issued']={'date-parts':[[int(x) for x in str(value).split('-')]]};break
    return out

def plain(node):
    if isinstance(node,list):return ''.join(plain(x) for x in node)
    if not isinstance(node,dict):return ''
    t,c=node.get('t'),node.get('c')
    if t=='Str':return c
    if t in ('Space','SoftBreak','LineBreak'):return ' '
    if t in ('Span','Link','Image','Cite','Quoted'):return plain(c[1])
    if t in ('Div',):return plain(c[1])
    return plain(c)

def render(refs, clusters, style, style_path=None):
    if style_path is None and (not isinstance(style,str) or style not in styles()):raise ValueError('Unbekannter CSL-Stil')
    path=style_path or STYLE_DIR/(style+'.csl')
    if style_path is None and not path.is_file() and USER_STYLE_DIR is not None: path=USER_STYLE_DIR/(style+'.csl')
    raw=path.read_bytes()
    if len(raw)>2_000_000 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('Unzulässige CSL-Datei')
    try:root=ET.fromstring(raw)
    except ET.ParseError as exc:raise ValueError('Ungültige CSL-Datei') from exc
    if root.tag!=NS+'style' or root.get('class')!='in-text' or root.find(NS+'citation') is None or root.find(NS+'bibliography') is None:raise ValueError('Eigenständiger In-Text-CSL-Stil mit Bibliografie erforderlich')
    exe=os.environ.get('REFHUB_PANDOC') or shutil.which('pandoc')
    if not exe:raise ValueError('CSL benötigt Pandoc 3.x lokal (PATH oder REFHUB_PANDOC).')
    # Markdown citations use only validated IDs; user metadata is supplied as local JSON.
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        bib=Path(d)/'references.json';bib.write_text(json.dumps([to_csl(r) for r in refs],ensure_ascii=False),encoding='utf-8')
        src='\n\n'.join('['+'; '.join('@'+i for i in cluster)+']' for cluster in clusters)
        try:
            p=subprocess.run([exe,'--sandbox','--from=markdown','--to=json','--citeproc','--bibliography='+str(bib),'--csl='+str(path)],input=src,encoding='utf-8',capture_output=True,timeout=40,cwd=d)
        except (OSError,subprocess.TimeoutExpired) as exc:raise ValueError('CSL-Prozessor nicht verfügbar oder Zeitlimit erreicht') from exc
        if p.returncode or '[WARNING] Citeproc:' in p.stderr:raise ValueError('CSL-Verarbeitung fehlgeschlagen: '+p.stderr[:500])
        data=json.loads(p.stdout)
    cites=[]; entries=[]; ids=[]; bib_attrs=[]
    for b in data['blocks']:
        if b['t']=='Para':
            c=b['c']; cites.append({'text':plain(c),'inlines':c})
        if b['t']=='Div' and b['c'][0][0]=='refs':
            bib_attrs=b['c'][0]
            for e in b['c'][1]:
                if e['t']=='Div':
                    ids.append(e['c'][0][0].removeprefix('ref-')); entries.append({'id':ids[-1],'text':plain(e),'blocks':e['c'][1]})
    if len(cites)!=len(clusters) or set(ids)!={r['id'] for r in refs}:raise ValueError('CSL-Ausgabe unvollständig; Dokument unverändert lassen')
    return {'style':style,'citationClusters':cites,'bibliographyEntries':entries,'bibliographyAttributes':bib_attrs,'bibliography':'\n'.join(e['text'] for e in entries),'orderedIds':ids,'count':len(ids),'citations':{c[0]:v['text'] for c,v in zip(clusters,cites) if len(c)==1}}
