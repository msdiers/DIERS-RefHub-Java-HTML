"""Local CSL catalogue and immutable installed style versions."""
import hashlib, json, os, re, threading, time, tempfile
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET
import refhub_csl as csl

ROOT='https://raw.githubusercontent.com/citation-style-language/styles/master/'
TREE='https://api.github.com/repos/citation-style-language/styles/git/trees/master?recursive=1'
SLUG=re.compile(r'[a-zA-Z0-9_-]{1,180}')
LOCK=threading.RLock()
CACHE=None

def fetch(url, limit):
    with urlopen(Request(url,headers={'User-Agent':'DIERS-RefHub/0.16.6','Accept':'*/*'}),timeout=15) as response:
        data=response.read(limit+1)
    if len(data)>limit:raise ValueError('Antwort zu groß')
    return data

def parse(raw):
    if not isinstance(raw,bytes) or len(raw)>2_000_000 or b'\x00' in raw or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():raise ValueError('Unzulässige CSL-Datei')
    raw.decode('utf-8-sig')
    try:r=ET.fromstring(raw)
    except ET.ParseError as e:raise ValueError('Ungültiges CSL-XML') from e
    if r.tag!=csl.NS+'style' or not r.get('version','').startswith('1.') or r.find(csl.NS+'info') is None:raise ValueError('CSL 1.x erforderlich')
    return r

def parent_id(url):
    u=urlsplit(url)
    if u.scheme not in ('http','https') or u.netloc not in ('www.zotero.org','zotero.org','citationstyles.org') or not u.path.startswith('/styles/') or u.query or u.fragment:raise ValueError('Nicht unterstützte CSL-Elternadresse')
    slug=u.path[len('/styles/'):]
    if not SLUG.fullmatch(slug):raise ValueError('Ungültige Eltern-ID')
    return slug

def resolve(raw, seen=(), locale=None):
    r=parse(raw); ns=csl.NS
    parents=[x.get('href','') for x in r.findall(ns+'info/'+ns+'link') if x.get('rel')=='independent-parent']
    if parents:
        if len(parents)!=1 or len(seen)>=5:raise ValueError('Ungültige CSL-Abhängigkeit')
        slug=parent_id(parents[0])
        if slug in seen:raise ValueError('Zyklische CSL-Abhängigkeit')
        bundled=csl.STYLE_DIR/(slug+'.csl')
        parent=bundled.read_bytes() if bundled.is_file() else fetch(ROOT+slug+'.csl',2_000_000)
        return resolve(parent,seen+(slug,),locale or r.get('default-locale'))
    if r.get('class')!='in-text' or r.find(ns+'citation') is None or r.find(ns+'bibliography') is None:raise ValueError('Nicht kompatibel: nur In-Text-Stile mit Literaturverzeichnis')
    if locale:r.set('default-locale',locale)
    return ET.tostring(r,encoding='utf-8',xml_declaration=True)

def catalogue(query):
    global CACHE
    q=str(query).strip().lower()
    if len(q)<2 or len(q)>150:raise ValueError('Suchbegriff: 2–150 Zeichen')
    with LOCK:
        if CACHE is None or time.monotonic()-CACHE[0]>3600:
            data=json.loads(fetch(TREE,15_000_000))
            if data.get('truncated'):raise ValueError('CSL-Katalog unvollständig')
            paths=[x['path'] for x in data['tree'] if x.get('type')=='blob' and re.fullmatch(r'(?:dependent/)?[a-zA-Z0-9_-]{1,180}\.csl',x['path'])]
            CACHE=(time.monotonic(),paths)
        tokens=re.findall(r'\w+',q)
        if not tokens:return []
        matches=[p for p in CACHE[1] if all(t in p.lower() for t in tokens)]
        matches.sort(key=lambda p:(not Path(p).stem.lower().startswith(q.replace(' ','-')),len(p),p))
        return [{'path':p,'title':Path(p).stem.replace('-',' ')} for p in matches[:100]]

def directory():
    if csl.USER_STYLE_DIR is None:raise ValueError('Stilordner nicht konfiguriert')
    d=csl.USER_STYLE_DIR;d.mkdir(parents=True,exist_ok=True);return d

def install(raw):
    source=parse(raw);title=source.findtext(csl.NS+'info/'+csl.NS+'title') or 'Eigener CSL-Stil'
    effective=resolve(raw)
    digest=hashlib.sha256(raw+b'\0'+effective).hexdigest()[:32];key='custom-'+digest
    d=directory()
    with LOCK:
        # Validate with actual citeproc before publishing to installed list.
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'validate.csl';p.write_bytes(effective)
            from refhub_word_format import add_word_runs
            add_word_runs(csl.render([{'id':'sample-1','title':'Example study','authors':'Miller, Anne','year':'2024','journal':'Example Journal'}],[['sample-1']],key,style_path=p))
        def atomic(path,data):
            with tempfile.NamedTemporaryFile(dir=d,delete=False) as f:f.write(data);name=f.name
            try:os.replace(name,path)
            finally:
                if os.path.exists(name):os.unlink(name)
        atomic(d/(key+'.csl'),effective)
        atomic(d/(key+'.source.xml'),raw)
        atomic(d/(key+'.json'),json.dumps({'id':key,'title':title,'hidden':False},ensure_ascii=False).encode())
    return {'id':key,'title':title}

def download(path):
    if not isinstance(path,str) or not re.fullmatch(r'(?:dependent/)?[a-zA-Z0-9_-]{1,180}\.csl',path):raise ValueError('Ungültiger Repository-Pfad')
    return install(fetch(ROOT+path,2_000_000))

def installed():
    rows=[{'id':k,'title':{'apa':'APA 7','nature':'Nature','vancouver':'Vancouver','elsevier-harvard':'Elsevier Harvard'}.get(k,k),'builtin':True,'hidden':False} for k in sorted(p.stem for p in csl.STYLE_DIR.glob('*.csl'))]
    d=directory()
    with LOCK:
        for p in sorted(d.glob('custom-*.json')):
            try:
                obj=json.loads(p.read_text(encoding='utf-8'))
                if obj['id']==p.stem and (d/(p.stem+'.csl')).is_file():rows.append(dict(obj,builtin=False))
            except (OSError,ValueError,KeyError,TypeError):continue
    return rows

def hide(key):
    if not isinstance(key,str) or not re.fullmatch(r'custom-[a-f0-9]{32}',key):raise ValueError('Grundstile können nicht entfernt werden')
    d=directory()
    with LOCK:
        p=d/(key+'.json');obj=json.loads(p.read_text(encoding='utf-8'));obj['hidden']=True
        with tempfile.NamedTemporaryFile(dir=d,delete=False) as f:f.write(json.dumps(obj,ensure_ascii=False).encode());name=f.name
        try:os.replace(name,p)
        finally:
            if os.path.exists(name):os.unlink(name)
    return {'id':key}
