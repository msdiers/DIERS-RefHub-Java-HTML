"""Provisional team client. No access to private library or persisted credentials."""
import argparse
import ipaddress
import json
import logging
import ssl
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import build_opener, HTTPSHandler, ProxyHandler, HTTPRedirectHandler, Request
from urllib.error import HTTPError, URLError
import uuid

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs): return None

class TeamClient:
    def __init__(self,url,token,ca=None,timeout=5):
        p=urlsplit(url)
        if p.scheme not in ('http','https') or not p.hostname or p.username or p.password or p.path not in ('','/') or p.query or p.fragment:
            raise ValueError('Invalid server URL')
        if p.scheme=='http':
            try: local=ipaddress.ip_address(p.hostname).is_loopback
            except ValueError: local=False
            if not local: raise ValueError('HTTPS required outside loopback')
        if not token or any(c.isspace() for c in token): raise ValueError('Invalid token')
        self.url=url.rstrip('/');self.token=token;self.timeout=timeout
        ctx=ssl.create_default_context(cafile=ca or None);ctx.minimum_version=ssl.TLSVersion.TLSv1_2
        self.opener=build_opener(ProxyHandler({}),NoRedirect(),HTTPSHandler(context=ctx))
    def request(self,path,method="GET",body=None):
        req=Request(self.url+path,method=method,data=json.dumps(body).encode() if body is not None else None,headers={'Authorization':'Bearer '+self.token,'Accept':'application/json','Content-Type':'application/json'})
        with self.opener.open(req,timeout=self.timeout) as response:
            raw=response.read(16*1024*1024+1)
            if len(raw)>16*1024*1024: raise ValueError('Response too large')
            return json.loads(raw)
    def get(self,path): return self.request(path)
    def create_collection(self,name): return self.request('/v1/collections','POST',{'name':name})['id']
    def members(self,cid): return self.get('/v1/collections/'+str(uuid.UUID(cid))+'/members')['members']
    def share(self,cid,uid,role): return self.request('/v1/collections/'+str(uuid.UUID(cid))+'/members/'+str(uuid.UUID(uid)),'PUT',{'role':role})
    def revoke(self,cid,uid): return self.request('/v1/collections/'+str(uuid.UUID(cid))+'/members/'+str(uuid.UUID(uid)),'DELETE')
    def put_ref(self,cid,rid,data,revision,operation_id=None):
        body={'data':data,'expected_revision':revision}
        if operation_id is not None:body['operation_id']=operation_id
        return self.request('/v1/collections/'+str(uuid.UUID(cid))+'/references/'+str(uuid.UUID(rid)),'PUT',body)
    def delete_ref(self,cid,rid,revision,operation_id):
        return self.request('/v1/collections/'+str(uuid.UUID(cid))+'/references/'+str(uuid.UUID(rid)),'DELETE',{'expected_revision':revision,'operation_id':operation_id})
    def connect(self):
        health=self.get('/v1/health')
        if health.get('api')!='0.17.3': raise ValueError('Incompatible server version')
        identity=self.get('/v1/me');uuid.UUID(identity['user_id'])
        return identity
    def collections(self): return self.get('/v1/collections')['collections']
    def references(self,cid): return self.get('/v1/collections/'+str(uuid.UUID(cid))+'/references')['references']

def modal_active(root):
    # Tcl returns a path even for internal ttk windows without Python wrappers.
    return bool(root.tk.call('grab', 'current', root._w))


def main():
    import tkinter as tk
    from tkinter import ttk, simpledialog, messagebox
    from concurrent.futures import ThreadPoolExecutor
    from tempfile import TemporaryDirectory
    from refhub_team_word import WordBridge
    from refhub_team_asset_ui import AssetDialog
    parser=argparse.ArgumentParser();parser.add_argument('--profile',required=True,type=Path);a=parser.parse_args()
    rootdir=a.profile.resolve();rootdir.mkdir(parents=True,exist_ok=True)
    logging.basicConfig(filename=rootdir/'team-client.log',level=logging.INFO,format='%(asctime)s %(message)s')
    config=rootdir/'connection.json'
    try: settings=json.loads(config.read_text(encoding='utf-8'))
    except (OSError,ValueError): settings={}
    root=tk.Tk();root.title('DIERS RefHub 0.17.4 | Team Pilot');root.geometry('850x680')
    pool=ThreadPoolExecutor(max_workers=1);client=None;collections=[];busy=False;refs=[];identity=None;sync=None;online=False;heartbeat_inflight=False;notified=set();dialog_active=False;word_bridge=None;viewer_dir=TemporaryDirectory(prefix='RefHubTeamViewer_',ignore_cleanup_errors=True)
    frame=ttk.Frame(root,padding=16);frame.pack(fill='both',expand=True)
    vars={k:tk.StringVar(value=settings.get(k,'')) for k in ('url','ca')};vars['token']=tk.StringVar()
    for i,(k,label) in enumerate([('url','Server URL'),('ca','CA certificate (PEM / optional)'),('token','Access token (session only)')]):
        ttk.Label(frame,text=label).grid(row=i,column=0,sticky='w');ttk.Entry(frame,textvariable=vars[k],show='*' if k=='token' else '').grid(row=i,column=1,sticky='ew',pady=4)
    status=tk.StringVar(value='Disconnected / Nicht verbunden');ttk.Label(frame,textvariable=status).grid(row=4,column=0,columnspan=2,sticky='w')
    choice=ttk.Combobox(frame,state='disabled');choice.grid(row=5,column=0,columnspan=2,sticky='ew',pady=8)
    listing=tk.Listbox(frame,exportselection=False);listing.grid(row=6,column=0,columnspan=2,sticky='nsew');frame.columnconfigure(1,weight=1);frame.rowconfigure(6,weight=1)
    def stop_word():
        nonlocal word_bridge
        if word_bridge is not None:
            word_bridge.stop();word_bridge=None
        word_btn.configure(text='Word Team aktivieren')
    def clear():
        stop_word()
        listing.delete(0,'end');choice.set('');choice.configure(values=[],state='disabled')
    def run(job,done):
        nonlocal busy,client,sync,online
        if busy:return
        previous=collections[choice.current()]['id'] if choice.current()>=0 else None
        busy=True;choice.configure(state='disabled');connect_btn.configure(state='disabled');refresh_btn.configure(state='disabled');actions.configure(state='disabled');status.set('Connecting / Verbindung läuft …');listing.delete(0,'end')
        future=pool.submit(job)
        def poll():
            nonlocal busy,client,sync,online,collections
            if not future.done():root.after(80,poll);return
            busy=False;connect_btn.configure(state='normal')
            try:done(future.result());logging.info('Operation successful')
            except Exception as exc:
                from refhub_team_sync import unavailable
                online=False;clear()
                if sync is not None and unavailable(exc):
                    collections=sync.snapshot()['collections']
                    choice.configure(values=[x['name']+' ('+x['role']+')' for x in collections],state='readonly')
                    for j,x in enumerate(collections):
                        if x['id']==previous:choice.current(j)
                    selected(None);actions.configure(state='readonly');refresh_btn.configure(state='normal')
                    status.set(sync_status()+' | Online-Aktion nicht bestätigt')
                else:
                    client=None;sync=None;actions.configure(state='disabled');refresh_btn.configure(state='disabled')
                    status.set('Zugriff/Verbindung fehlgeschlagen: '+(str(exc.code) if isinstance(exc,HTTPError) else type(exc).__name__))
                logging.warning('Connection failed: %s',type(exc).__name__)
        root.after(80,poll)
    def sync_status():
        states=[r[4] for r in sync.pending()] if sync else []
        return ('Online' if online else 'Offline – lokaler Cache')+' | Offen: '+str(states.count('pending'))+' | Konflikte: '+str(states.count('conflict'))+' | Blockiert/Fehler: '+str(states.count('blocked')+states.count('failed'))
    def connect():
        nonlocal client,sync,online
        clear();client=None;sync=None;online=False
        url,ca,token=(vars[k].get().strip() for k in ('url','ca','token'))
        vars['token'].set('')
        def job():
            from refhub_team_sync import Sync
            c=TeamClient(url,token,ca);s,identity,on=Sync.open(rootdir,c);return c,s.snapshot()['collections'],identity,s,on
        def done(result):
            nonlocal client,collections,identity,sync,online
            client,collections,identity,sync,online=result
            config.write_text(json.dumps({'url':url,'ca':ca}),encoding='utf-8')
            choice.configure(values=[x['name']+' ('+x['role']+')' for x in collections],state='readonly');refresh_btn.configure(state='normal');choice.configure(state='readonly')
            if collections:choice.current(0);selected(None)
            actions.configure(state='readonly');status.set(sync_status());root.after_idle(announce_conflicts)
        run(job,done)
    def announce_conflicts():
        if not sync or busy or dialog_active or modal_active(root):return
        rows=[r for r in sync.pending() if r[4]=='conflict' and r[6] not in notified]
        if rows:
            notified.add(rows[0][6])
            resolve_conflict(rows[0])
    def apply_remote_view(new_cols):
        """Apply the pulled snapshot on Tk thread, retaining collection and reference UUID selection."""
        nonlocal collections,refs
        idx=choice.current();cid=collections[idx]['id'] if 0<=idx<len(collections) else None
        sel=listing.curselection();rid=refs[sel[0]]['id'] if sel and sel[0]<len(refs) else None
        new_refs=sync.view(cid) if cid and any(x['id']==cid for x in new_cols) else []
        if new_cols!=collections:
            collections=new_cols
            choice.configure(values=[x['name']+' ('+x['role']+')' for x in collections]);choice.set('')
            for j,c in enumerate(collections):
                if c['id']==cid:choice.current(j);break
            if word_bridge is not None and not any(x['id']==word_bridge.server.session.cid for x in collections):stop_word()
        if new_refs!=refs:
            scroll=listing.yview()[0];refs=new_refs;listing.delete(0,'end')
            for j,r in enumerate(refs):
                listing.insert('end',str(r['data'].get('title',''))+' | r'+str(r['revision'])+(' | lokal' if r.get('pending') else ''))
                if r['id']==rid:listing.selection_set(j);listing.activate(j)
            listing.yview_moveto(scroll)
        status.set(sync_status())
    def refresh():
        i=choice.current()
        if client is None:return
        cid=collections[i]['id'] if i>=0 else None;c=client
        def done(result):
            nonlocal refs,collections,online
            collections,refs,online=result
            status.set(sync_status())
            choice.configure(values=[x['name']+' ('+x['role']+')' for x in collections]);choice.set('')
            for j,x in enumerate(collections):
                if x['id']==cid:choice.current(j)
            for r in refs:listing.insert('end',str(r['data'].get('title',''))+' | r'+str(r['revision'])+(' | lokal' if r.get('pending') else ''))
            refresh_btn.configure(state='normal');choice.configure(state='readonly');actions.configure(state='readonly')
            root.after_idle(announce_conflicts)
        def job():
            on=sync.cycle();cols=sync.snapshot()['collections'];return cols,sync.view(cid) if cid and any(x['id']==cid for x in cols) else [],on
        run(job,done)
    def show_local_change():
        if online:refresh()
        else:selected(None);status.set(sync_status())
    def action(_=None, edit=False):
        if busy or client is None:return
        op='Titel bearbeiten / Edit title' if edit else actions.get();actions.set('');i=choice.current();c=client
        cid=collections[i]['id'] if i>=0 else None
        role=collections[i]['role'] if i>=0 else None
        def updated(_):
            nonlocal collections,refs
            # Refresh membership and reference view in a separate explicit action.
            refs=[];choice.configure(state='readonly');refresh_btn.configure(state='normal');actions.configure(state='readonly');refresh()
        if op=='Neue Sammlung / New collection':
            if not online:messagebox.showwarning('Offline','Sammlungen nur online anlegen.',parent=root);return
            name=simpledialog.askstring('Sammlung','Name',parent=root)
            if not name:return
            def job():c.create_collection(name);return c.collections()
            def done(cols):
                nonlocal collections
                collections=cols;choice.configure(values=[x['name']+' ('+x['role']+')' for x in cols],state='readonly');choice.set('');updated(None)
            run(job,done);return
        if not cid:messagebox.showwarning('Sammlung','Bitte zuerst eine Sammlung auswählen.',parent=root);return
        if not online and op not in ('Neue Referenz / New reference','Titel bearbeiten / Edit title','Referenz löschen / Delete reference'):
            messagebox.showwarning('Offline','Nur Referenzänderungen sind offline verfügbar.',parent=root);return
        if op=='Mitglieder / Members' and role=='owner':
            def done(rows):
                messagebox.showinfo('Mitglieder', '\n'.join(x['label']+' | '+x['role']+' | '+x['user_id'] for x in rows),parent=root);updated(None)
            run(lambda:c.members(cid),done);return
        if op in ('Leser freigeben / Share reader','Bearbeiter freigeben / Share editor','Entziehen / Revoke') and role=='owner':
            uid=simpledialog.askstring('Benutzer','Exakte Benutzer-UUID (vom Empfänger):',parent=root)
            if not uid:return
            try:uuid.UUID(uid)
            except ValueError:messagebox.showerror('UUID','Ungültig',parent=root);return
            if not messagebox.askyesno('Bestätigen',op+'\n'+uid,parent=root):return
            run(lambda:c.revoke(cid,uid) if op.startswith('Entziehen') else c.share(cid,uid,'reader' if op.startswith('Leser') else 'editor'),updated);return
        if op in ('Neue Referenz / New reference','Titel bearbeiten / Edit title','Referenz löschen / Delete reference') and role in ('owner','editor'):
            if not op.startswith('Neue'):
                sel=listing.curselection()
                if not sel or sel[0]>=len(refs):
                    messagebox.showwarning('Referenz','Bitte zuerst eine Referenz markieren.',parent=root);return
                r=refs[sel[0]];rid=r['id'];rev=r['revision'];data=dict(r['data'])
            else:rid=str(uuid.uuid4());rev=0;data={}
            if op.startswith('Referenz löschen'):
                if not messagebox.askyesno('Löschen','Referenz in der gemeinsamen Sammlung löschen?\n'+str(data.get('title','')),parent=root):return
                try:sync.enqueue(cid,rid,rev,None)
                except ValueError as exc:messagebox.showwarning('Referenz',str(exc),parent=root);return
                show_local_change();return
            title=simpledialog.askstring('Referenz','Synthetischer Titel',initialvalue=data.get('title',''),parent=root)
            if not title:return
            data['title']=title
            try:sync.enqueue(cid,rid,rev,data)
            except ValueError as exc:messagebox.showwarning('Referenz',str(exc),parent=root);return
            show_local_change();return
        messagebox.showwarning('Berechtigung','Aktion für diese Rolle nicht verfügbar.',parent=root)
    actions=ttk.Combobox(frame,state='disabled',values=['Neue Sammlung / New collection','Mitglieder / Members','Leser freigeben / Share reader','Bearbeiter freigeben / Share editor','Entziehen / Revoke','Neue Referenz / New reference','Titel bearbeiten / Edit title','Referenz löschen / Delete reference']);actions.grid(row=8,column=0,columnspan=2,sticky='ew');actions.bind('<<ComboboxSelected>>',action)
    ttk.Button(frame,text='Meine UUID / My UUID',command=lambda:messagebox.showinfo('UUID',identity['user_id'] if client and identity else 'Nicht verbunden',parent=root)).grid(row=9,column=0,sticky='w')
    connect_btn=ttk.Button(frame,text='Connect / Verbinden',command=connect);connect_btn.grid(row=3,column=0,sticky='w')
    refresh_btn=ttk.Button(frame,text='Read / Aktualisieren',command=refresh,state='disabled');refresh_btn.grid(row=3,column=1,sticky='w')
    def selected(_):
        nonlocal refs
        refs=sync.view(collections[choice.current()]['id']) if sync and choice.current()>=0 else [];listing.delete(0,'end')
        for r in refs:listing.insert('end',str(r['data'].get('title',''))+' | r'+str(r['revision'])+(' | lokal' if r.get('pending') else ''))
    choice.bind('<<ComboboxSelected>>',selected)
    def resolve_conflict(row=None):
        nonlocal dialog_active
        if busy or not sync or not client or dialog_active:return
        rows=[r for r in sync.pending() if r[4] in ('conflict','blocked','failed')]
        if not rows:messagebox.showinfo('Sync','Keine Konflikte',parent=root);return
        cid,rid,rev,data,state,detail,op=row or rows[0]
        if state=='blocked':
            if messagebox.askyesno('Zugriff entzogen','Änderung verworfen; Meldung entfernen?',parent=root):sync.remove(cid,rid,op);status.set(sync_status())
        elif state=='failed':
            if messagebox.askyesno('Sync-Fehler','Nicht gesendete Änderung verwerfen?\n'+detail,parent=root):sync.remove(cid,rid,op);status.set(sync_status())
        else:
            local=json.loads(data);server=json.loads(detail);remote=server.get('current_data')
            local_text='Referenz löschen' if local is None else str(local.get('title',''))
            remote_text='Referenz gelöscht/nicht vorhanden' if remote is None else str(remote.get('title',''))
            dialog_active=True
            try:decision=messagebox.askyesnocancel('Konflikt','Lokal (Basis r'+str(rev)+'): '+local_text+'\nServer (r'+str(server['current_revision'])+'): '+remote_text+'\n\nJa: lokale Änderung auf aktuelle Serverversion anwenden.\nNein: Serverversion behalten.\nAbbrechen: später entscheiden.',parent=root)
            finally:dialog_active=False
            if decision is not None:sync.resolve(cid,rid,decision);show_local_change()
    ttk.Button(frame,text='Konflikte / Conflicts',command=resolve_conflict).grid(row=9,column=1,sticky='e')
    def tick():
        nonlocal heartbeat_inflight
        try:
            if sync and client and not busy and not heartbeat_inflight and not dialog_active and not modal_active(root):
                session=sync;future=pool.submit(session.probe);heartbeat_inflight=True
                def poll_probe():
                    nonlocal heartbeat_inflight,online,client,sync
                    if not future.done():root.after(100,poll_probe);return
                    heartbeat_inflight=False
                    try:
                        if session is not sync or busy or dialog_active or modal_active(root):return
                        remote=future.result()
                        if remote is None:
                            online=False;apply_remote_view(session.snapshot()['collections'])
                        elif not online or any(r[4]=='pending' for r in session.pending()):
                            refresh()
                        else:
                            apply_remote_view(remote);announce_conflicts()
                    except Exception as exc:
                        # No fallback to a cache on authentication, certificate or protocol failures.
                        clear();client=None;sync=None;online=False;actions.configure(state='disabled');refresh_btn.configure(state='disabled')
                        status.set('Zugriff/Verbindung fehlgeschlagen: '+(str(exc.code) if isinstance(exc,HTTPError) else type(exc).__name__))
                        logging.exception('Heartbeat failed')
                root.after(100,poll_probe)
        except Exception:
            logging.exception('Heartbeat scheduling failed; retry at next interval')
        finally:
            root.after(5000,tick)
    root.after(5000,tick)
    def open_assets(kind):
        nonlocal dialog_active
        if busy or not sync or dialog_active:return
        i=choice.current();sel=listing.curselection()
        if i<0 or (kind=='pdf' and (not sel or sel[0]>=len(refs))):
            messagebox.showwarning('Teamdateien','Bitte zuerst '+('eine Referenz' if kind=='pdf' else 'eine Sammlung')+' auswählen.',parent=root);return
        col=collections[i];rid=refs[sel[0]]['id'] if kind=='pdf' else 'collection'
        if not sync.assets.permitted(col['id'],rid,kind):
            messagebox.showwarning('Teamdateien','Referenz muss zuerst synchronisiert sein.',parent=root);return
        dialog_active=True
        def closed():
            nonlocal dialog_active
            dialog_active=False
        def error(exc):
            # Fail closed on explicit authentication rejection; next heartbeat clears the UI.
            if isinstance(exc,HTTPError) and exc.code==401:sync.invalidate()
        try:AssetDialog(root,pool,sync.assets,col['id'],rid,kind,col['role'],online,viewer_dir.name,closed,error)
        except Exception as exc:
            dialog_active=False;messagebox.showerror('Teamdateien',str(exc),parent=root)
    def toggle_word():
        nonlocal word_bridge,dialog_active
        if word_bridge is not None:stop_word();return
        i=choice.current()
        if busy or not client or not sync or not online or i<0:return
        cid=collections[i]['id']
        if not messagebox.askyesno('Word Team-Pilot','Word ausschließlich für diese Team-Sammlung freischalten?\nPrivate RefHub-Hauptanwendung vorher schließen. Nur ein Team-Word-Pilot pro Rechner. Ausschließlich synthetische Daten.',parent=root):return
        dialog_active=True;word_btn.configure(state='disabled');future=pool.submit(WordBridge,client,sync.uid,cid)
        def done():
            nonlocal word_bridge,dialog_active
            if not future.done():root.after(80,done);return
            dialog_active=False;word_btn.configure(state='normal')
            try:
                word_bridge=future.result();word_btn.configure(text='Word Team deaktivieren');messagebox.showinfo('Word Team','Team-Sammlung für Word aktiv. Bitte neues, leeres Dokument verwenden.',parent=root)
            except Exception as exc:messagebox.showerror('Word Team',str(exc),parent=root)
        root.after(80,done)
    extra=ttk.Frame(frame);extra.grid(row=11,column=0,columnspan=2,sticky='ew',pady=(8,0))
    ttk.Button(extra,text='Team-PDFs / PDFs',command=lambda:open_assets('pdf')).pack(side='left',padx=(0,8))
    ttk.Button(extra,text='Team-Zitierstile / CSL',command=lambda:open_assets('csl')).pack(side='left',padx=(0,8))
    word_btn=ttk.Button(extra,text='Word Team aktivieren',command=toggle_word);word_btn.pack(side='left')
    ttk.Button(frame,text='Titel bearbeiten / Edit title',command=lambda:action(edit=True)).grid(row=10,column=0,sticky='w')
    listing.bind('<Double-Button-1>',lambda e:action(edit=True))
    ttk.Label(frame,text='Pilot: synthetic data only. Private library remains separate.').grid(row=7,column=0,columnspan=2,sticky='w')
    def close_window():
        if dialog_active:return
        stop_word();pool.shutdown(wait=False,cancel_futures=True);viewer_dir.cleanup();root.destroy()
    root.protocol('WM_DELETE_WINDOW',close_window);root.mainloop()
    if word_bridge is not None:stop_word()
if __name__=='__main__':main()
