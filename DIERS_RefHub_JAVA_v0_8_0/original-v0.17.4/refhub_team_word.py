"""Opt-in, read-only Word API adapter for one authorised team collection.
The frozen v0.16.6 COM add-in can use its existing local protocol. No private
library access, no persisted token and no Word requests forwarded unauthenticated.
"""
import base64, hashlib, json, re, threading, tempfile, socket
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs
from urllib.error import HTTPError, URLError
import refhub_csl
from refhub_team import valid_uuid
from refhub_team_assets import validate
from refhub_word_live import find_references, render_document, reference_id, STYLES
from refhub_word_format import add_word_runs

class TeamWordSession:
    def __init__(self, client, uid, cid):
        if not valid_uuid(cid) or not valid_uuid(uid):raise ValueError('Invalid team identity')
        self.client=client;self.uid=uid;self.cid=cid;self.library_id='team-'+cid
        self.active=True
        self.records()
    def records(self):
        if not self.active:raise ValueError('Team Word session closed')
        if self.client.connect()['user_id']!=self.uid:raise ValueError('Team identity changed')
        # Remote ACL checked on every request; fail closed offline and after revocation.
        rows=self.client.references(self.cid)
        return [dict(r['data'],id=r['id']) for r in rows]
    def binding(self, value):
        if value not in ('',self.library_id):raise ValueError('Falsche RefHub-Bibliothek. Dokument unverändert.')
    def style_manifest(self):
        return self.client.get('/v1/collections/'+self.cid+'/assets/csl/collection')['assets']
    def style_rows(self):
        self.records()
        labels={'apa':'APA 7','nature':'Nature','vancouver':'Vancouver','elsevier-harvard':'Elsevier Harvard'}
        rows=[dict(id=p.stem,title=labels.get(p.stem,p.stem),hidden=False,builtin=True) for p in sorted(refhub_csl.STYLE_DIR.glob('*.csl'))]
        rows.extend(dict(id='team-'+r['digest'],title='Team · '+r['name'].removesuffix('.csl'),hidden=False,builtin=False) for r in self.style_manifest())
        return rows
    def find(self, args):
        self.binding(args.get('libraryId',[''])[0]);refs=self.records();wanted=args.get('ids',[''])[0]
        if wanted:
            ids=wanted.split(',');by_id={r['id']:r for r in refs}
            if len(ids)>100:raise ValueError('Zu viele IDs')
            for i in ids:
                reference_id(i)
                if i not in by_id:raise ValueError('Referenz nicht in der Teambibliothek')
            found=[find_references([by_id[i]])[0] for i in ids]
        else:found=find_references(refs,args.get('q',[''])[0])
        styles=[r['id'] for r in self.style_rows()]+list(STYLES)
        return {'libraryId':self.library_id,'references':found,'styles':styles}
    def render(self, body):
        if not isinstance(body,dict):raise ValueError('Invalid Word request')
        self.binding(body.get('libraryId',''));refs=self.records();ids=body.get('ids');style=body.get('style','apa')
        if not isinstance(style,str):raise ValueError('Ungültiger Stil')
        if re.fullmatch(r'team-[0-9a-f]{64}',style):
            if not isinstance(ids,list) or len(ids)>5000:raise ValueError('Ungültige Zitierliste')
            clusters=[v if isinstance(v,list) else [v] for v in ids]
            by_id={r['id']:r for r in refs};chosen={}
            for cluster in clusters:
                if not cluster or len(cluster)>100:raise ValueError('Ungültige Zitationsgruppe')
                for i in cluster:
                    reference_id(i)
                    if i not in by_id:raise ValueError('Referenz nicht in der Teambibliothek')
                    chosen[i]=by_id[i]
            digest=style[5:]
            obj=self.client.get('/v1/collections/'+self.cid+'/assets/csl/collection/'+digest)
            raw=base64.b64decode(obj['content'],validate=True)
            if hashlib.sha256(raw).hexdigest()!=digest:raise ValueError('CSL integrity check failed')
            validate('csl',raw)
            if not clusters:result={'style':style,'citations':{},'citationClusters':[],'bibliographyEntries':[],'bibliography':'','count':0,'orderedIds':[]}
            else:
                with tempfile.TemporaryDirectory() as t:
                    p=Path(t)/'style.csl';p.write_bytes(raw)
                    result=add_word_runs(refhub_csl.render(list(chosen.values()),clusters,style,style_path=p))
        else:
            if style not in STYLES and style not in {p.stem for p in refhub_csl.STYLE_DIR.glob('*.csl')}:raise ValueError('Unbekannter Team-Zitierstil')
            result=render_document(refs,ids,style)
        # Check ACL again after rendering, which can take several seconds.
        self.records();result['libraryId']=self.library_id;return result

class WordHandler(BaseHTTPRequestHandler):
    def setup(self):super().setup();self.connection.settimeout(10)
    def log_message(self,*args):pass
    def reply(self,status,data):
        raw=json.dumps(data,ensure_ascii=False).encode();self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw)))
        self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.end_headers();self.wfile.write(raw)
    def allowed(self):
        p=self.server.server_port
        # Only the existing desktop integration, not web origins; loopback server.
        return self.headers.get('Host','').lower() in (f'127.0.0.1:{p}',f'localhost:{p}') and not self.headers.get('Origin') and not self.headers.get('Sec-Fetch-Site') and self.server.session.active
    def dispatch(self,method):
        if not self.allowed():return self.reply(403,{'error':'Lokaler Word-Zugriff verweigert'})
        path=urlsplit(self.path);s=self.server.session
        try:
            if method=='GET' and path.path=='/api/health':
                # "version" is the existing Word protocol discriminator; the pilot build is separate.
                return self.reply(200,{'app':'DIERS RefHub','version':'0.16.6','teamPilotVersion':'0.17.4','mode':'team-word'})
            if method=='GET' and path.path=='/api/word/live/references':return self.reply(200,s.find(parse_qs(path.query)))
            if method=='POST' and path.path in ('/api/word/live/render','/api/word/styles'):
                n=int(self.headers.get('Content-Length','0'))
                if not 2<=n<=100_000 or self.headers.get_content_type()!='application/json':raise ValueError('Ungültige Word-Anfrage')
                body=json.loads(self.rfile.read(n))
                if path.path=='/api/word/styles':
                    if body=={'action':'list'}:return self.reply(200,{'styles':s.style_rows()})
                    raise ValueError('Teamstile bitte im Team-Client freigeben. Stilverwaltung in Word ist hier schreibgeschützt.')
                return self.reply(200,s.render(body))
            return self.reply(404,{'error':'not_found'})
        except HTTPError as e:return self.reply(403 if e.code in (401,403,404) else 502,{'error':'Teamzugriff nicht verfügbar oder entzogen. Dokument unverändert.'})
        except (URLError,TimeoutError,ConnectionError):return self.reply(503,{'error':'Teamserver nicht erreichbar. Dokument unverändert.'})
        except (ValueError,TypeError,KeyError,OSError) as e:return self.reply(400,{'error':str(e)[:500]})
    def do_GET(self):return self.dispatch('GET')
    def do_POST(self):return self.dispatch('POST')

def make_word_bridge(session,port=8850):
    server=ThreadingHTTPServer(('127.0.0.1',port),WordHandler);server.session=session
    return server

class WordBridge:
    def __init__(self,client,uid,cid,port=8850):
        # Single selected collection; no automatic registration or fallback to another collection.
        if port==8850:
            for candidate in range(8850,8855):
                with socket.socket() as test:
                    test.settimeout(0.2)
                    if test.connect_ex(('127.0.0.1',candidate))==0:raise ValueError('RefHub/Word-Port belegt. Hauptanwendung und andere Team-Word-Sitzungen zuerst schließen.')
        session=TeamWordSession(client,uid,cid);self.server=make_word_bridge(session,port)
        self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
    def stop(self):
        self.server.session.active=False;self.server.shutdown();self.server.server_close()
