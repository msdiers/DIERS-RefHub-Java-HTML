"""Synthetic-data team pilot. Scoped SQLite snapshots, durable operations and retry.
The cache is separate from the private library. Local token verifiers are not tokens.
"""
import hashlib, hmac, json, sqlite3, uuid, socket, ssl, secrets
from contextlib import closing, contextmanager
from urllib.error import HTTPError, URLError
from refhub_team import BIB_FIELDS, valid_uuid, init_local_team_cache, reference_fingerprint


def unavailable(e):
    return isinstance(e,(TimeoutError,ConnectionError)) or (isinstance(e,URLError) and isinstance(e.reason,(TimeoutError,ConnectionError,socket.gaierror)) and not isinstance(e.reason,ssl.SSLError))


class Sync:
    def __init__(self,path,client,uid):
        if not valid_uuid(uid):raise ValueError('Invalid identity')
        self.path=path; self.client=client; self.uid=uid;self.scope=client.url+'|'+uid
        self.initialize(path)
        from refhub_team_assets import AssetCache
        self.assets=AssetCache(self)

    @staticmethod
    def initialize(path):
        with closing(sqlite3.connect(path)) as d, d:
            d.execute('PRAGMA secure_delete=ON')
            d.executescript('''CREATE TABLE IF NOT EXISTS snapshots(scope TEXT PRIMARY KEY, payload TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS queue(scope TEXT,cid TEXT,rid TEXT,rev INTEGER,data TEXT,state TEXT,detail TEXT,operation_id TEXT NOT NULL,PRIMARY KEY(scope,cid,rid));
            CREATE TABLE IF NOT EXISTS offline_auth(scope TEXT PRIMARY KEY,url TEXT NOT NULL,uid TEXT NOT NULL,salt TEXT NOT NULL,verifier TEXT NOT NULL);''')

    @staticmethod
    def verifier(token,salt):
        return hashlib.pbkdf2_hmac('sha256',token.encode(),bytes.fromhex(salt),200000).hex()

    @classmethod
    def open(cls,profile,client):
        path=init_local_team_cache(profile)
        cls.initialize(path)
        try:identity=client.connect()
        except Exception as e:
            denied=isinstance(e,HTTPError) and e.code==401
            if not unavailable(e) and not denied:raise
            # Only a previously authenticated identity, with the original token re-entered.
            with closing(sqlite3.connect(path)) as d:
                rows=d.execute('SELECT uid,salt,verifier FROM offline_auth WHERE url=?',(client.url,)).fetchall()
            for uid,salt,verifier in rows:
                if hmac.compare_digest(cls.verifier(client.token,salt),verifier):
                    session=cls(path,client,uid)
                    if denied:session.invalidate();raise
                    return session,{'user_id':uid},False
            if denied:raise
            raise ValueError('Offline login requires a previously authenticated account') from e
        s=cls(path,client,identity['user_id']);salt=secrets.token_hex(16)
        with s.db() as d:d.execute('INSERT OR REPLACE INTO offline_auth VALUES(?,?,?,?,?)',(s.scope,client.url,s.uid,salt,s.verifier(client.token,salt)))
        return s,identity,s.cycle()

    @contextmanager
    def db(self):
        with closing(sqlite3.connect(self.path,timeout=10)) as d:
            d.execute('PRAGMA secure_delete=ON')
            with d: yield d

    def snapshot(self):
        with self.db() as d:
            r=d.execute('SELECT payload FROM snapshots WHERE scope=?',(self.scope,)).fetchone()
        return json.loads(r[0]) if r else {'collections':[],'refs':{}}

    def pending(self):
        with self.db() as d:
            return d.execute('SELECT cid,rid,rev,data,state,detail,operation_id FROM queue WHERE scope=? ORDER BY rowid',(self.scope,)).fetchall()

    def enqueue(self,cid,rid,rev,data):
        if not valid_uuid(cid) or not valid_uuid(rid) or type(rev)!=int or rev<0:raise ValueError('Invalid operation')
        if data is not None and (not isinstance(data,dict) or set(data)-BIB_FIELDS or any(type(v) not in (str,int,type(None)) for v in data.values())):raise ValueError('Private fields forbidden')
        with self.db() as d:
            d.execute('BEGIN IMMEDIATE')
            snapshot=d.execute('SELECT payload FROM snapshots WHERE scope=?',(self.scope,)).fetchone()
            if not snapshot or not any(c['id']==cid and c['role'] in ('owner','editor') for c in json.loads(snapshot[0])['collections']):raise ValueError('No cached write permission')
            old=d.execute('SELECT state,rev FROM queue WHERE scope=? AND cid=? AND rid=?',(self.scope,cid,rid)).fetchone()
            if old and old[0]!='pending':raise ValueError('Resolve conflict first')
            if old:rev=old[1]
            d.execute('INSERT INTO queue VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(scope,cid,rid) DO UPDATE SET data=excluded.data,operation_id=excluded.operation_id',(self.scope,cid,rid,rev,json.dumps(data),'pending','',str(uuid.uuid4())))

    def remove(self,cid,rid,op=None):
        with self.db() as d:
            d.execute('DELETE FROM queue WHERE scope=? AND cid=? AND rid=? AND (? IS NULL OR operation_id=?)',(self.scope,cid,rid,op,op))

    def mark(self,cid,rid,state,detail,op):
        with self.db() as d:
            d.execute('UPDATE queue SET state=?,detail=?,data=CASE WHEN ?=\'blocked\' THEN \'{}\' ELSE data END WHERE scope=? AND cid=? AND rid=? AND operation_id=?',(state,json.dumps(detail),state,self.scope,cid,rid,op))

    def save_snapshot(self,cols,refs):
        roles={c['id']:c['role'] for c in cols}
        with self.db() as d:
            d.execute('BEGIN IMMEDIATE')
            d.execute('INSERT OR REPLACE INTO snapshots VALUES(?,?)',(self.scope,json.dumps({'collections':cols,'refs':refs})))
            # Remove inaccessible assets immediately, before any further network request.
            allowed_refs={(cid,r['id']) for cid,rs in refs.items() for r in rs if cid in roles}
            for cid,rid,kind,digest in d.execute('SELECT cid,rid,kind,digest FROM cached_assets WHERE scope=?',(self.scope,)).fetchall():
                if cid not in roles or (kind=='pdf' and (cid,rid) not in allowed_refs):
                    d.execute('DELETE FROM cached_assets WHERE scope=? AND cid=? AND rid=? AND kind=? AND digest=?',(self.scope,cid,rid,kind,digest))
            for cid, in d.execute('SELECT DISTINCT cid FROM queue WHERE scope=?',(self.scope,)).fetchall():
                if roles.get(cid) not in ('owner','editor'):
                    # No retained shared payload after revocation/downgrade; only a notification marker.
                    d.execute('UPDATE queue SET state=?,data=?,detail=? WHERE scope=? AND cid=?',('blocked','{}','{}',self.scope,cid))

    def pull(self):
        cols=self.client.collections();old=self.snapshot()['refs'];refs={}
        # Apply known revocations before fetching anything else; network failure cannot restore them.
        self.save_snapshot(cols,{c['id']:old.get(c['id'],[]) for c in cols})
        for c in list(cols):
            try:refs[c['id']]=self.client.references(c['id'])
            except HTTPError as e:
                if e.code not in (403,404):raise
                cols.remove(c);old.pop(c['id'],None)
                self.save_snapshot(cols,{x['id']:refs.get(x['id'],old.get(x['id'],[])) for x in cols})
        self.save_snapshot(cols,refs)
        self.assets.reconcile()

    def invalidate(self):
        with self.db() as d:
            d.execute('DELETE FROM offline_auth WHERE scope=?',(self.scope,))
            d.execute('DELETE FROM snapshots WHERE scope=?',(self.scope,))
            d.execute('DELETE FROM cached_assets WHERE scope=?',(self.scope,))
            d.execute("UPDATE queue SET state='blocked',data='{}',detail='{}' WHERE scope=?",(self.scope,))

    def apply_ack(self,cid,rid,payload,ack,op):
        # Persist local view + queue acknowledgement atomically. A retry may receive the same receipt.
        with self.db() as d:
            d.execute('BEGIN IMMEDIATE')
            row=d.execute('SELECT payload FROM snapshots WHERE scope=?',(self.scope,)).fetchone()
            if row and not ack.get('replayed'):
                snapshot=json.loads(row[0]);rows={r['id']:r for r in snapshot['refs'].get(cid,[])}
                if cid in snapshot['refs'] and rows.get(rid,{}).get('revision',0)<=ack['revision']:
                    if payload is None:rows.pop(rid,None)
                    else:rows[rid]={'id':rid,'revision':ack['revision'],'data':dict(payload,id=rid)}
                    snapshot['refs'][cid]=list(rows.values());d.execute('UPDATE snapshots SET payload=? WHERE scope=?',(json.dumps(snapshot),self.scope))
            d.execute('DELETE FROM queue WHERE scope=? AND cid=? AND rid=? AND operation_id=?',(self.scope,cid,rid,op))

    def check_identity(self):
        if self.client.connect()['user_id']!=self.uid:
            self.invalidate();raise ValueError('Server identity changed')

    def probe(self):
        """Check authorised collection fingerprints and pull only when they change."""
        try:
            self.check_identity(); remote=self.client.get('/v1/state'); snap=self.snapshot()
            cols=remote['collections']
            local={cid:reference_fingerprint(rows) for cid,rows in snap['refs'].items()}
            if cols!=snap['collections'] or local!=remote['versions']:
                self.pull()
            else:self.assets.reconcile()
            return self.snapshot()['collections']
        except Exception as e:
            if unavailable(e):return None
            if isinstance(e,HTTPError) and e.code==401:self.invalidate()
            raise

    def cycle(self):
        try:
            self.check_identity()
            self.pull()
            for cid,rid,rev,data,state,detail,op in self.pending():
                if state!='pending':continue
                payload=json.loads(data)
                try:
                    ack=self.client.delete_ref(cid,rid,rev,op) if payload is None else self.client.put_ref(cid,rid,payload,rev,op)
                except HTTPError as e:
                    if e.code==409:
                        current=json.load(e)
                        self.mark(cid,rid,'conflict' if current.get('error')=='revision_conflict' else 'failed',current,op)
                    elif e.code in (403,404):
                        self.mark(cid,rid,'blocked',{},op)
                        snap=self.snapshot();cols=[c for c in snap['collections'] if c['id']!=cid or e.code==403]
                        if e.code==403:cols=[dict(c,role='reader') if c['id']==cid else c for c in cols]
                        self.save_snapshot(cols,{c['id']:snap['refs'].get(c['id'],[]) for c in cols})
                    elif e.code in (400,413):self.mark(cid,rid,'failed',{'error':e.code},op)
                    else:raise
                else:self.apply_ack(cid,rid,payload,ack,op)
            self.pull();return True
        except Exception as e:
            if unavailable(e):return False
            if isinstance(e,HTTPError) and e.code==401:self.invalidate()
            raise

    def resolve(self,cid,rid,keep_local):
        row=next(r for r in self.pending() if r[:2]==(cid,rid))
        if not keep_local:self.remove(cid,rid,row[6]);return
        if row[4]!='conflict':raise ValueError('No writable conflict')
        current=json.loads(row[5]);rev=current['current_revision']
        with self.db() as d:
            d.execute('UPDATE queue SET rev=?,state=?,detail=?,operation_id=? WHERE scope=? AND cid=? AND rid=? AND operation_id=?',(rev,'pending','',str(uuid.uuid4()),self.scope,cid,rid,row[6]))

    def view(self,cid):
        rows={r['id']:r for r in self.snapshot()['refs'].get(cid,[])}
        for c,r,rev,data,state,detail,op in self.pending():
            if c==cid and state=='pending':
                payload=json.loads(data)
                if payload is None:rows.pop(r,None)
                else:rows[r]={'id':r,'revision':rev,'data':payload,'pending':True}
        return list(rows.values())
