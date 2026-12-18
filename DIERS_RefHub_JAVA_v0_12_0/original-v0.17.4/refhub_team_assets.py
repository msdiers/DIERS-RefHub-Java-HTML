"""Bounded, immutable team assets. Only explicitly selected files are transferred."""
import base64, hashlib
from contextlib import closing
from pathlib import Path
from refhub_team import valid_uuid, utc

MAX_ASSET = 8*1024*1024
MAX_WIRE = 12*1024*1024

def validate(kind, raw):
    if not isinstance(raw,bytes) or not 0<len(raw)<=MAX_ASSET: raise ValueError('Invalid file size')
    if kind=='pdf':
        if not raw.startswith(b'%PDF-'): raise ValueError('PDF header required')
        from refhub_vendor.pypdf import PdfReader
        import io
        try:
            reader=PdfReader(io.BytesIO(raw),strict=False)
            if reader.is_encrypted or not len(reader.pages): raise ValueError('Encrypted or empty PDF')
        except Exception as exc: raise ValueError('Invalid PDF') from exc
    elif kind=='csl':
        from refhub_style_manager import parse
        from refhub_csl import NS
        r=parse(raw)
        if r.get('class')!='in-text' or r.find(NS+'citation') is None or r.find(NS+'bibliography') is None or any(x.get('rel')=='independent-parent' for x in r.findall(NS+'info/'+NS+'link')): raise ValueError('Independent in-text CSL required')
    else: raise ValueError('Invalid asset kind')

class Assets:
    def __init__(self,store):
        self.store=store
    def handle(self,uid,cid,rid,kind,method,digest=None,body=None):
        if not valid_uuid(cid) or kind not in ('pdf','csl') or (kind=='pdf' and not valid_uuid(rid)) or (kind=='csl' and rid!='collection') or (digest is not None and (len(digest)!=64 or any(c not in '0123456789abcdef' for c in digest))):return 404,{'error':'not_found'}
        s=self.store
        with s.lock,closing(s.connect()) as db,db:
            db.execute('BEGIN IMMEDIATE' if method!='GET' else 'BEGIN')
            role=s.role(db,cid,uid)
            if not role or (kind=='pdf' and not db.execute('SELECT 1 FROM team_refs WHERE collection_id=? AND id=? AND deleted=0',(cid,rid)).fetchone()):return 404,{'error':'not_found'}
            if method!='GET' and role not in ('owner','editor'):return 403,{'error':'forbidden'}
            key=(cid,rid,kind)
            if method=='GET':
                if digest is None:
                    rows=db.execute('SELECT digest,name,length(content) FROM team_assets WHERE cid=? AND rid=? AND kind=? ORDER BY name,digest',key).fetchall()
                    return 200,{'assets':[dict(digest=d,name=n,size=z) for d,n,z in rows]}
                row=db.execute('SELECT name,content FROM team_assets WHERE cid=? AND rid=? AND kind=? AND digest=?',key+(digest,)).fetchone()
                return (200,{'name':row[0],'digest':digest,'content':base64.b64encode(row[1]).decode()}) if row else (404,{'error':'not_found'})
            if method=='DELETE' and digest:
                if kind=='csl':return 403,{'error':'immutable_style'}
                db.execute("INSERT INTO asset_audit(cid,rid,kind,digest,name,actor,action,changed_at) SELECT cid,rid,kind,digest,name,?,'removed',? FROM team_assets WHERE cid=? AND rid=? AND kind=? AND digest=?",(uid,utc())+key+(digest,))
                db.execute('DELETE FROM team_assets WHERE cid=? AND rid=? AND kind=? AND digest=?',key+(digest,));return 200,{'deleted':True}
            if method!='PUT' or not digest:return 400,{'error':'invalid_payload'}
            try:
                if set(body)!= {'name','content'}:raise ValueError()
                name=body['name'];raw=base64.b64decode(body['content'],validate=True)
                if not isinstance(name,str) or not 1<=len(name)<=180 or any(ord(c)<32 or c in '/\\:' for c in name) or not name.lower().endswith('.'+kind):raise ValueError()
                if hashlib.sha256(raw).hexdigest()!=digest:raise ValueError()
                validate(kind,raw)
            except (ValueError,TypeError,KeyError):return 400,{'error':'invalid_asset'}
            inserted=db.execute('INSERT OR IGNORE INTO team_assets VALUES(?,?,?,?,?,?)',key+(digest,name,raw)).rowcount
            if inserted:db.execute('INSERT INTO asset_audit(cid,rid,kind,digest,name,actor,action,changed_at) VALUES(?,?,?,?,?,?,?,?)',key+(digest,name,uid,'shared',utc()))
            return 200,{'digest':digest}

class AssetCache:
    def __init__(self,sync):
        self.sync=sync
        with sync.db() as db:db.execute('CREATE TABLE IF NOT EXISTS cached_assets(scope TEXT,cid TEXT,rid TEXT,kind TEXT,digest TEXT,name TEXT,content BLOB,PRIMARY KEY(scope,cid,rid,kind,digest))')
    def path(self,cid,rid,kind,digest=None):
        return '/v1/collections/'+cid+'/assets/'+kind+'/'+rid+('/'+digest if digest else '')
    def permitted(self,cid,rid,kind):
        snap=self.sync.snapshot()
        return any(c['id']==cid for c in snap['collections']) and (kind=='csl' and rid=='collection' or kind=='pdf' and any(r['id']==rid for r in snap['refs'].get(cid,[])))
    def upload(self,cid,rid,kind,file):
        p=Path(file)
        with p.open('rb') as f:raw=f.read(MAX_ASSET+1)
        validate(kind,raw);digest=hashlib.sha256(raw).hexdigest()
        return self.sync.client.request(self.path(cid,rid,kind,digest),'PUT',{'name':p.name,'content':base64.b64encode(raw).decode()})
    def list(self,cid,rid,kind,online):
        if not self.permitted(cid,rid,kind):raise ValueError('No cached permission')
        if online:return self.sync.client.get(self.path(cid,rid,kind))['assets']
        with self.sync.db() as db:return [dict(digest=d,name=n,size=z) for d,n,z in db.execute('SELECT digest,name,length(content) FROM cached_assets WHERE scope=? AND cid=? AND rid=? AND kind=?',(self.sync.scope,cid,rid,kind))]
    def cached_ids(self,cid,rid,kind):
        with self.sync.db() as db:return {r[0] for r in db.execute('SELECT digest FROM cached_assets WHERE scope=? AND cid=? AND rid=? AND kind=?',(self.sync.scope,cid,rid,kind))}
    def remove(self,cid,rid,kind,digest):
        result=self.sync.client.request(self.path(cid,rid,kind,digest),'DELETE')
        with self.sync.db() as db:db.execute('DELETE FROM cached_assets WHERE scope=? AND cid=? AND rid=? AND kind=? AND digest=?',(self.sync.scope,cid,rid,kind,digest))
        return result
    def download(self,cid,rid,kind,digest,online):
        if not self.permitted(cid,rid,kind):raise ValueError('No cached permission')
        key=(self.sync.scope,cid,rid,kind,digest)
        if online:
            r=self.sync.client.get(self.path(cid,rid,kind,digest));raw=base64.b64decode(r['content'],validate=True)
            if hashlib.sha256(raw).hexdigest()!=digest:raise ValueError('Integrity check failed')
            validate(kind,raw)
            with self.sync.db() as db:db.execute('INSERT OR REPLACE INTO cached_assets VALUES(?,?,?,?,?,?,?)',key+(r['name'],raw))
            return r['name'],raw
        with self.sync.db() as db:row=db.execute('SELECT name,content FROM cached_assets WHERE scope=? AND cid=? AND rid=? AND kind=? AND digest=?',key).fetchone()
        if not row or hashlib.sha256(row[1]).hexdigest()!=digest:raise ValueError('Asset not available offline')
        return row
    def reconcile(self):
        # Called after a successful pull; verify each locally cached asset against current ACL and manifest.
        with self.sync.db() as db:rows=db.execute('SELECT cid,rid,kind,digest FROM cached_assets WHERE scope=?',(self.sync.scope,)).fetchall()
        from urllib.error import HTTPError
        manifests={}
        for cid,rid,kind,digest in rows:
            key=cid,rid,kind
            if key not in manifests:
                manifests[key]=set()
                if self.permitted(cid,rid,kind):
                    try:manifests[key]={a['digest'] for a in self.list(cid,rid,kind,True)}
                    except HTTPError as e:
                        if e.code not in (403,404):raise
            if digest not in manifests[key]:
                with self.sync.db() as db:db.execute('DELETE FROM cached_assets WHERE scope=? AND cid=? AND rid=? AND kind=? AND digest=?',(self.sync.scope,cid,rid,kind,digest))
