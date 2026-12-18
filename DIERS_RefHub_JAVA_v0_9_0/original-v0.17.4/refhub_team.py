"""DIERS RefHub v0.17.4: provisional team-server transport (stdlib only).

Pilot only: loopback by default; LAN requires TLS. No production enrollment.
"""
import argparse
import ssl
import ipaddress
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
import uuid
from contextlib import closing
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

MAX_BODY = 1024 * 1024
SCHEMA = 4
BIB_FIELDS={'id','title','authors','year','journal','doi','type','abstract','volume','issue','pages','publisher','place','edition','isbn','issn','url','language','editors','bookTitle','series','institution','reportNumber','accessDate'}

def reference_fingerprint(rows):
    return hashlib.sha256(json.dumps(sorted((r['id'],r['revision']) for r in rows),separators=(',',':')).encode()).hexdigest()

def public_data(data):
    return {k:v for k,v in data.items() if k in BIB_FIELDS and isinstance(v,(str,int,type(None))) and not isinstance(v,bool)}

def utc():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')

def valid_uuid(value):
    try:
        return str(uuid.UUID(value)) == value
    except (ValueError, AttributeError, TypeError):
        return False

class TeamStore:
    """Independent server storage, never the existing RefHub_library.sqlite3."""
    def __init__(self, path):
        self.path = Path(path).expanduser().resolve()
        if self.path.name.lower() == 'refhub_library.sqlite3':
            raise ValueError('Teamserver darf keine private Bibliothek öffnen')
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        with closing(self.connect()) as db, db:
            if db.execute('PRAGMA user_version').fetchone()[0] > SCHEMA:
                raise RuntimeError('Neueres Teamdatenbank-Schema')
            db.executescript('''
                CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, label TEXT NOT NULL UNIQUE);
                CREATE TABLE IF NOT EXISTS tokens (hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id));
                CREATE TABLE IF NOT EXISTS collections (id TEXT PRIMARY KEY, name TEXT NOT NULL, owner_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS membership (collection_id TEXT NOT NULL REFERENCES collections(id), user_id TEXT NOT NULL REFERENCES users(id), role TEXT NOT NULL CHECK(role IN ('owner','editor','reader')), PRIMARY KEY(collection_id,user_id));
                CREATE TABLE IF NOT EXISTS team_refs (collection_id TEXT NOT NULL REFERENCES collections(id), id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0), data_json TEXT NOT NULL, changed_by TEXT NOT NULL, changed_at TEXT NOT NULL, PRIMARY KEY(collection_id,id));
                CREATE TABLE IF NOT EXISTS change_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, collection_id TEXT NOT NULL, ref_id TEXT NOT NULL, revision INTEGER NOT NULL, user_id TEXT NOT NULL, before_json TEXT, after_json TEXT NOT NULL, changed_at TEXT NOT NULL);
            ''')
            db.execute("CREATE TABLE IF NOT EXISTS membership_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, collection_id TEXT NOT NULL, actor_id TEXT NOT NULL, target_id TEXT NOT NULL, old_role TEXT, new_role TEXT, changed_at TEXT NOT NULL)")
            if 'deleted' not in {r[1] for r in db.execute('PRAGMA table_info(team_refs)')}:
                db.execute('ALTER TABLE team_refs ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1))')
            db.execute('CREATE TABLE IF NOT EXISTS operation_receipts (user_id TEXT NOT NULL, operation_id TEXT NOT NULL, request_hash TEXT NOT NULL, result_json TEXT NOT NULL, PRIMARY KEY(user_id,operation_id))')
            db.execute('CREATE TABLE IF NOT EXISTS team_assets(cid TEXT NOT NULL, rid TEXT NOT NULL, kind TEXT NOT NULL, digest TEXT NOT NULL, name TEXT NOT NULL, content BLOB NOT NULL, PRIMARY KEY(cid,rid,kind,digest))')
            db.execute('CREATE TABLE IF NOT EXISTS asset_audit(id INTEGER PRIMARY KEY AUTOINCREMENT,cid TEXT NOT NULL,rid TEXT NOT NULL,kind TEXT NOT NULL,digest TEXT NOT NULL,name TEXT NOT NULL,actor TEXT NOT NULL,action TEXT NOT NULL,changed_at TEXT NOT NULL)')
            db.execute('PRAGMA user_version=4')
        from refhub_team_assets import Assets
        self.assets=Assets(self)

    def connect(self):
        db = sqlite3.connect(str(self.path), timeout=15)
        db.execute('PRAGMA foreign_keys=ON')
        db.execute('PRAGMA busy_timeout=15000')
        return db

    def create_user(self, label):
        if not isinstance(label,str) or not 1 <= len(label.strip()) <= 100:
            raise ValueError('Ungültiger Benutzername')
        user_id = str(uuid.uuid4()); token = secrets.token_urlsafe(32)
        with self.lock, closing(self.connect()) as db:
            with db:
                db.execute('INSERT INTO users VALUES (?,?)', (user_id,label.strip()))
                db.execute('INSERT INTO tokens VALUES (?,?)', (hashlib.sha256(token.encode()).hexdigest(),user_id))
        return user_id, token

    def user_for(self, bearer):
        if not isinstance(bearer,str) or len(bearer)>512:
            return None
        digest=hashlib.sha256(bearer.encode()).hexdigest()
        with closing(self.connect()) as db:
            row=db.execute('SELECT user_id FROM tokens WHERE hash=?',(digest,)).fetchone()
        return row[0] if row else None

    def create_collection(self, owner_id, name):
        if not isinstance(name,str) or not 1 <= len(name.strip()) <= 200:
            raise ValueError('Ungültiger Sammlungsname')
        cid=str(uuid.uuid4())
        with self.lock, closing(self.connect()) as db:
            with db:
                db.execute('INSERT INTO collections VALUES (?,?,?,?)',(cid,name.strip(),owner_id,utc()))
                db.execute('INSERT INTO membership VALUES (?,?,?)',(cid,owner_id,'owner'))
        return cid

    def collections(self, user_id):
        with closing(self.connect()) as db:
            rows=db.execute('SELECT c.id,c.name,m.role FROM collections c JOIN membership m ON c.id=m.collection_id WHERE m.user_id=? ORDER BY c.name,c.id',(user_id,)).fetchall()
        return [{'id':r[0],'name':r[1],'role':r[2]} for r in rows]

    def state(self, uid):
        # Lightweight revision fingerprint; never returns unauthorised collection IDs.
        with self.lock, closing(self.connect()) as db:
            db.execute('BEGIN')
            rows=db.execute('SELECT c.id,c.name,m.role FROM collections c JOIN membership m ON c.id=m.collection_id WHERE m.user_id=? ORDER BY c.name,c.id',(uid,)).fetchall()
            cols=[dict(id=r[0],name=r[1],role=r[2]) for r in rows]
            versions={cid:reference_fingerprint([dict(id=r[0],revision=r[1]) for r in db.execute('SELECT id,revision FROM team_refs WHERE collection_id=? AND deleted=0',(cid,))]) for cid,_,_ in rows}
            return {'collections':cols,'versions':versions}

    def role(self, db, cid, uid):
        row=db.execute('SELECT role FROM membership WHERE collection_id=? AND user_id=?',(cid,uid)).fetchone()
        return row[0] if row else None

    def members(self, cid, uid):
        with self.lock, closing(self.connect()) as db:
            role=self.role(db,cid,uid)
            if role is None: return 404, {'error':'not_found'}
            if role!='owner': return 403, {'error':'forbidden'}
            rows=db.execute('SELECT m.user_id,u.label,m.role FROM membership m JOIN users u ON u.id=m.user_id WHERE m.collection_id=? ORDER BY u.label',(cid,)).fetchall()
            return 200, {'members':[dict(user_id=r[0],label=r[1],role=r[2]) for r in rows]}

    def set_member(self,cid,actor,target,new_role):
        with self.lock, closing(self.connect()) as db:
            with db:
                db.execute('BEGIN IMMEDIATE')
                role=self.role(db,cid,actor)
                if role is None: return 404, {'error':'not_found'}
                if role!='owner': return 403, {'error':'forbidden'}
                if new_role not in ('editor','reader',None): return 400, {'error':'invalid_role'}
                old=self.role(db,cid,target)
                if old=='owner': return 403, {'error':'owner_immutable'}
                if not db.execute('SELECT 1 FROM users WHERE id=?',(target,)).fetchone(): return 404, {'error':'not_found'}
                if old!=new_role:
                    if new_role is None: db.execute('DELETE FROM membership WHERE collection_id=? AND user_id=?',(cid,target))
                    else: db.execute('INSERT INTO membership VALUES (?,?,?) ON CONFLICT(collection_id,user_id) DO UPDATE SET role=excluded.role',(cid,target,new_role))
                    db.execute('INSERT INTO membership_audit(collection_id,actor_id,target_id,old_role,new_role,changed_at) VALUES (?,?,?,?,?,?)',(cid,actor,target,old,new_role,utc()))
                return 200, {'user_id':target,'role':new_role}

    def references(self, cid, user_id):
        with self.lock, closing(self.connect()) as db:
            db.execute("BEGIN")
            if self.role(db,cid,user_id) is None: return None
            rows=db.execute('SELECT id,revision,data_json FROM team_refs WHERE collection_id=? AND deleted=0 ORDER BY id',(cid,)).fetchall()
        return [{'id':r[0],'revision':r[1],'data':public_data(json.loads(r[2]))} for r in rows]

    def put_ref(self, cid, user_id, rid, data, expected_revision, operation_id=None, delete=False):
        if not valid_uuid(cid) or not valid_uuid(rid) or not isinstance(data,dict):
            return 400, {'error':'invalid_payload'}
        if not isinstance(expected_revision,int) or isinstance(expected_revision,bool) or expected_revision<0:
            return 400, {'error':'expected_revision_required'}
        if operation_id is not None and not valid_uuid(operation_id): return 400, {'error':'invalid_operation_id'}
        if delete and data: return 400, {'error':'invalid_payload'}
        # Strict bibliographic projection: no arbitrary or nested private fields.
        allowed=BIB_FIELDS
        if set(data)-allowed or any(not isinstance(v,(str,int,type(None))) or isinstance(v,bool) for v in data.values()):
            return 400, {'error':'private_fields_forbidden'}
        if data.get('id') not in (None,rid): return 400, {'error':'identity_mismatch'}
        data={} if delete else dict(data,id=rid)
        serialized=json.dumps(data,ensure_ascii=False,sort_keys=True)
        if len(serialized.encode())>MAX_BODY: return 413, {'error':'too_large'}
        request_hash=hashlib.sha256(json.dumps([cid,rid,expected_revision,data,delete],sort_keys=True).encode()).hexdigest()
        with self.lock, closing(self.connect()) as db:
            with db:
                db.execute("BEGIN IMMEDIATE")
                role=self.role(db,cid,user_id)
                if role is None: return 404, {'error':'not_found'}
                if role=='reader': return 403, {'error':'forbidden'}
                if operation_id:
                    receipt=db.execute('SELECT request_hash,result_json FROM operation_receipts WHERE user_id=? AND operation_id=?',(user_id,operation_id)).fetchone()
                    if receipt:
                        if receipt[0]!=request_hash:return 409,{'error':'operation_id_reused'}
                        return 200,dict(json.loads(receipt[1]),replayed=True)
                row=db.execute('SELECT revision,data_json,deleted FROM team_refs WHERE collection_id=? AND id=?',(cid,rid)).fetchone()
                actual=row[0] if row else 0
                if actual!=expected_revision:
                    return 409, {'error':'revision_conflict','current_revision':actual,'current_data':public_data(json.loads(row[1])) if row and not row[2] else None}
                rev=actual+1; now=utc()
                db.execute('INSERT INTO team_refs(collection_id,id,revision,data_json,changed_by,changed_at,deleted) VALUES (?,?,?,?,?,?,?) ON CONFLICT(collection_id,id) DO UPDATE SET revision=excluded.revision,data_json=excluded.data_json,changed_by=excluded.changed_by,changed_at=excluded.changed_at,deleted=excluded.deleted',(cid,rid,rev,serialized,user_id,now,int(delete)))
                db.execute('INSERT INTO change_audit(collection_id,ref_id,revision,user_id,before_json,after_json,changed_at) VALUES(?,?,?,?,?,?,?)',(cid,rid,rev,user_id,row[1] if row else None,serialized,now))
                result={'id':rid,'revision':rev}
                if delete:
                    db.execute("INSERT INTO asset_audit(cid,rid,kind,digest,name,actor,action,changed_at) SELECT cid,rid,kind,digest,name,?,'reference_deleted',? FROM team_assets WHERE cid=? AND rid=? AND kind='pdf'",(user_id,now,cid,rid))
                    db.execute("DELETE FROM team_assets WHERE cid=? AND rid=? AND kind='pdf'",(cid,rid))
                    result['deleted']=True
                if operation_id:db.execute('INSERT INTO operation_receipts VALUES (?,?,?,?)',(user_id,operation_id,request_hash,json.dumps(result)))
        return 200,result

class TeamHandler(BaseHTTPRequestHandler):
    store = None
    def reply(self,status,payload):
        encoded=json.dumps(payload,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(encoded)))
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Content-Type-Options','nosniff')
        self.end_headers();self.wfile.write(encoded)
    def auth(self):
        h=self.headers.get('Authorization','')
        if not h.startswith('Bearer '): return None
        return self.store.user_for(h[7:])
    def asset_route(self,uid,method):
        parts=urlsplit(self.path).path.strip('/').split('/')
        if len(parts) not in (6,7) or parts[:2]!=['v1','collections'] or parts[3]!='assets':return False
        body=None
        if method=='PUT':
            from refhub_team_assets import MAX_WIRE
            body,error=self.read_body(MAX_WIRE)
            if error:self.reply(*error);return True
        self.reply(*self.store.assets.handle(uid,parts[2],parts[5],parts[4],method,parts[6] if len(parts)==7 else None,body));return True
    def do_GET(self):
        path=urlsplit(self.path).path
        if path=='/v1/health': return self.reply(200,{'status':'ok','api':'0.17.3','pilot_version':'0.17.4','features':['reference_state','team_assets'],'network_ready':isinstance(self.connection,ssl.SSLSocket)})
        uid=self.auth()
        if uid is None: return self.reply(401,{'error':'unauthorized'})
        if self.asset_route(uid,'GET'):return
        if path=='/v1/me': return self.reply(200,{'user_id':uid})
        if path=='/v1/state':return self.reply(200,self.store.state(uid))
        if path=='/v1/collections': return self.reply(200,{'collections':self.store.collections(uid)})
        parts=path.strip('/').split('/')
        if len(parts)==4 and parts[:2]==['v1','collections'] and parts[3]=='members' and valid_uuid(parts[2]):
            return self.reply(*self.store.members(parts[2],uid))
        if len(parts)==4 and parts[:2]==['v1','collections'] and parts[3]=='references' and valid_uuid(parts[2]):
            result=self.store.references(parts[2],uid)
            if result is None: return self.reply(404,{'error':'not_found'})
            return self.reply(200,{'references':result})
        return self.reply(404,{'error':'not_found'})
    def read_body(self,limit=MAX_BODY):
        try: n=int(self.headers.get('Content-Length','-1'))
        except ValueError: n=-1
        if not 0<=n<=limit: return None, (413,{'error':'invalid_size'})
        try: body=json.loads(self.rfile.read(n))
        except (ValueError,UnicodeDecodeError): return None,(400,{'error':'invalid_json'})
        if not isinstance(body,dict): return None,(400,{'error':'invalid_payload'})
        return body,None
    def do_POST(self):
        uid=self.auth()
        if uid is None: return self.reply(401,{'error':'unauthorized'})
        if urlsplit(self.path).path!='/v1/collections': return self.reply(404,{'error':'not_found'})
        body,error=self.read_body()
        if error: return self.reply(*error)
        if set(body)!={'name'}: return self.reply(400,{'error':'invalid_payload'})
        try: cid=self.store.create_collection(uid,body['name'])
        except ValueError: return self.reply(400,{'error':'invalid_payload'})
        return self.reply(201,{'id':cid})
    def do_PUT(self):
        uid=self.auth()
        if uid is None: return self.reply(401,{'error':'unauthorized'})
        if self.asset_route(uid,'PUT'):return
        parts=urlsplit(self.path).path.strip('/').split('/')
        if len(parts)!=5 or parts[:2]!=['v1','collections'] or parts[3] not in ('references','members') or not valid_uuid(parts[2]) or not valid_uuid(parts[4]):
            return self.reply(404,{'error':'not_found'})
        body,error=self.read_body()
        if error: return self.reply(*error)
        if parts[3]=='members':
            if set(body)!={'role'} or body['role'] not in ('editor','reader'): return self.reply(400,{'error':'invalid_role'})
            return self.reply(*self.store.set_member(parts[2],uid,parts[4],body['role']))
        if set(body) not in ({'data','expected_revision'},{'data','expected_revision','operation_id'}): return self.reply(400,{'error':'invalid_payload'})
        return self.reply(*self.store.put_ref(parts[2],uid,parts[4],body['data'],body['expected_revision'],body.get('operation_id')))
    def do_DELETE(self):
        uid=self.auth()
        if uid is None: return self.reply(401,{'error':'unauthorized'})
        if self.asset_route(uid,'DELETE'):return
        parts=urlsplit(self.path).path.strip('/').split('/')
        if len(parts)!=5 or parts[:2]!=['v1','collections'] or parts[3] not in ('members','references') or not valid_uuid(parts[2]) or not valid_uuid(parts[4]): return self.reply(404,{'error':'not_found'})
        if parts[3]=='members':return self.reply(*self.store.set_member(parts[2],uid,parts[4],None))
        body,error=self.read_body()
        if error:return self.reply(*error)
        if set(body)!={'expected_revision','operation_id'} or not valid_uuid(body.get('operation_id')):return self.reply(400,{'error':'invalid_payload'})
        return self.reply(*self.store.put_ref(parts[2],uid,parts[4],{},body['expected_revision'],body['operation_id'],delete=True))

def init_local_team_cache(directory):
    """Additive initialization. No migration of private refs, PDFs or Word identity."""
    root=Path(directory).expanduser().resolve();root.mkdir(parents=True,exist_ok=True)
    path=root/'RefHub_team_cache.sqlite3'
    with closing(sqlite3.connect(path)) as db:
        with db:
            db.executescript('''
                CREATE TABLE IF NOT EXISTS team_identity (key TEXT PRIMARY KEY, value TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS team_cache (collection_id TEXT NOT NULL, ref_id TEXT NOT NULL, revision INTEGER NOT NULL, data_json TEXT NOT NULL, PRIMARY KEY(collection_id,ref_id));
                CREATE TABLE IF NOT EXISTS sync_outbox (operation_id TEXT PRIMARY KEY, collection_id TEXT NOT NULL, ref_id TEXT NOT NULL, base_revision INTEGER NOT NULL, payload_json TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS sync_conflicts (id TEXT PRIMARY KEY, operation_id TEXT NOT NULL, server_json TEXT NOT NULL, local_json TEXT NOT NULL, detected_at TEXT NOT NULL);
            ''')
            db.execute("INSERT OR IGNORE INTO team_identity VALUES ('client_id',?)",(str(uuid.uuid4()),))
    return path

def prepare_local_migration(directory):
    """Explicit, reversible preparation; only SQLite is backed up here.

    PDFs and user styles are not moved or copied by this preliminary step.
    No reference or Word identity is uploaded or transformed.
    """
    root=Path(directory).expanduser().resolve()
    private=root/'RefHub_library.sqlite3'
    if not private.is_file():
        raise FileNotFoundError('Keine vorhandene private Bibliothek gefunden')
    with closing(sqlite3.connect(f'file:{private.as_posix()}?mode=ro',uri=True)) as source:
        if source.execute('PRAGMA integrity_check').fetchone()[0]!='ok':
            raise RuntimeError('Private Bibliothek inkonsistent')
        required={'app_state','references_library'}
        existing={row[0] for row in source.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not required.issubset(existing):
            raise RuntimeError('Unbekanntes Bibliotheksformat')
        version=source.execute('PRAGMA user_version').fetchone()[0]
        if version>7: raise RuntimeError('Unbekanntes neueres lokales Schema')
        identity=source.execute("SELECT value FROM app_state WHERE key='word_library_id'").fetchone()
        count=source.execute('SELECT count(*) FROM references_library').fetchone()[0]
        folder=root/'Backups';folder.mkdir(parents=True,exist_ok=True)
        backup=folder/('RefHub_before_team_0170_'+utc().replace(':','').replace('+','_')+'_'+secrets.token_hex(4)+'.sqlite3')
        try:
            with closing(sqlite3.connect(backup)) as target:
                source.backup(target)
            with closing(sqlite3.connect(backup)) as check:
                if check.execute('PRAGMA integrity_check').fetchone()[0]!='ok':
                    raise RuntimeError('Sicherung inkonsistent')
                if check.execute('SELECT count(*) FROM references_library').fetchone()[0]!=count:
                    raise RuntimeError('Sicherung unvollständig')
        except BaseException:
            backup.unlink(missing_ok=True)
            raise
    try:
        cache=init_local_team_cache(root)
    except BaseException:
        # Private library and verified backup are kept even on cache init failure.
        raise
    return {'private_schema':version,'reference_count':count,
            'word_library_id':identity[0] if identity else None,
            'backup':str(backup),'team_cache':str(cache),
            'private_records_uploaded':0}

def make_server(store, port=8890, bind='127.0.0.1', cert=None, key=None):
    address=ipaddress.IPv4Address(bind)
    if bool(cert)!=bool(key) or (not address.is_loopback and not cert):
        raise ValueError('LAN requires TLS certificate and key')
    context=None
    if cert:
        context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.minimum_version=ssl.TLSVersion.TLSv1_2
        context.load_cert_chain(cert,key)
    class Handler(TeamHandler):
        def setup(self):
            super().setup(); self.connection.settimeout(15)
    Handler.store=store
    server=ThreadingHTTPServer((bind,port),Handler)
    if context:
        # Handshake in worker, not in the accept loop.
        original=server.finish_request
        def finish(request,address):
            request.settimeout(10)
            with context.wrap_socket(request,server_side=True) as secured:
                original(secured,address)
        server.finish_request=finish
    return server

def serve(store, port=8890, bind='127.0.0.1', cert=None, key=None):
    with make_server(store,port,bind,cert,key) as server:
        print(f'Teamserver {bind}:{server.server_port} TLS={bool(cert)}',flush=True)
        try: server.serve_forever()
        except KeyboardInterrupt: pass

def main():
    parser=argparse.ArgumentParser(description='DIERS RefHub v0.17.4 provisional Teamserver')
    parser.add_argument('--db',type=Path,required=True)
    commands=parser.add_subparsers(dest='command',required=True)
    srv=commands.add_parser('serve');srv.add_argument('--port',type=int,default=8890);srv.add_argument('--bind',default='127.0.0.1');srv.add_argument('--cert');srv.add_argument('--key')
    commands.add_parser('create-user').add_argument('label')
    coll=commands.add_parser('create-collection');coll.add_argument('owner_id');coll.add_argument('name')
    a=parser.parse_args();store=TeamStore(a.db)
    if a.command=='serve': serve(store,a.port,a.bind,a.cert,a.key)
    elif a.command=='create-user':
        uid,token=store.create_user(a.label);print('user_id:',uid,'\nBearer token (nur lokal sicher verwahren):',token)
    else: print('collection_id:',store.create_collection(a.owner_id,a.name))
if __name__=='__main__':main()
