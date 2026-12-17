"""Small, explicit Team Pilot file-sharing dialog; all transport work off Tk thread."""
import os, subprocess, sys, logging
from pathlib import Path
from urllib.error import HTTPError
import tkinter as tk
from tkinter import ttk, filedialog, messagebox
from refhub_team_sync import unavailable

class AssetDialog:
    def __init__(self,parent,pool,cache,cid,rid,kind,role,online,viewer_dir,on_close,on_error):
        self.parent=parent;self.pool=pool;self.cache=cache;self.cid=cid;self.rid=rid;self.kind=kind;self.role=role;self.online=online;self.viewer_dir=Path(viewer_dir);self.on_close=on_close;self.on_error=on_error
        self.busy=False;self.rows=[];self.win=tk.Toplevel(parent);self.win.title('Team-PDFs / Shared PDFs' if kind=='pdf' else 'Team-Zitierstile / Shared CSL styles');self.win.transient(parent);self.win.geometry('720x430')
        frame=ttk.Frame(self.win,padding=12);frame.pack(fill='both',expand=True)
        ttk.Label(frame,text='Online · Dateien explizit freigeben' if online else 'Offline · nur zuvor geladene Dateien').pack(anchor='w')
        ttk.Label(frame,text='Freigaben gelten für alle Leseberechtigten dieser Sammlung. Keine automatische Übernahme privater Anhänge.',wraplength=660).pack(anchor='w',pady=(4,8))
        self.listbox=tk.Listbox(frame,exportselection=False);self.listbox.pack(fill='both',expand=True);self.listbox.bind('<<ListboxSelect>>',lambda _:self.buttons_state())
        self.status=tk.StringVar(value='');ttk.Label(frame,textvariable=self.status,wraplength=660).pack(anchor='w',pady=6)
        bar=ttk.Frame(frame);bar.pack(fill='x');self.buttons={}
        for key,text,cmd in [('refresh','Aktualisieren',self.refresh),('upload','Datei freigeben',self.upload),('cache','Offline verfügbar machen',lambda:self.download('cache')),('open','PDF öffnen',lambda:self.download('open')),('save','Speichern unter …',lambda:self.download('save')),('remove','Freigabe entziehen',self.remove)]:
            if key=='open' and kind!='pdf' or key=='remove' and kind!='pdf':continue
            self.buttons[key]=ttk.Button(bar,text=text,command=cmd);self.buttons[key].grid(row=0 if key in ('refresh','upload','cache') else 1,column={'refresh':0,'upload':1,'cache':2,'open':0,'save':1,'remove':2}[key],padx=3,pady=3,sticky='ew')
        self.close_btn=ttk.Button(frame,text='Schließen',command=self.close);self.close_btn.pack(anchor='e',pady=(6,0));self.win.protocol('WM_DELETE_WINDOW',self.close);self.win.grab_set();self.refresh()
    def buttons_state(self):
        selected=bool(self.listbox.curselection())
        for key,b in self.buttons.items():
            allow=not self.busy and (key=='refresh' or key=='upload' and self.online and self.role in ('owner','editor') or key=='remove' and selected and self.online and self.role in ('owner','editor') or key=='cache' and selected and self.online or key in ('open','save') and selected)
            b.configure(state='normal' if allow else 'disabled')
        self.close_btn.configure(state='disabled' if self.busy else 'normal')
    def job(self,fn,done):
        if self.busy:return
        self.busy=True;self.buttons_state();self.status.set('Aktion läuft …');future=self.pool.submit(fn)
        def poll():
            if not future.done():self.win.after(80,poll);return
            self.busy=False
            try:result=future.result();self.status.set('');done(result)
            except Exception as exc:
                # Explicit transport errors; do not silently downgrade authenticated requests to cached data.
                if unavailable(exc):self.status.set('Verbindung unterbrochen. Dialog schließen und Offline-Status abwarten.')
                elif isinstance(exc,HTTPError):self.status.set('Server hat Aktion abgewiesen (HTTP '+str(exc.code)+').')
                else:self.status.set(str(exc)[:400])
                self.on_error(exc)
                logging.warning('Team asset action failed: %s',type(exc).__name__)
            if self.win.winfo_exists():self.buttons_state()
        self.win.after(80,poll)
    def current(self):
        idx=self.listbox.curselection()
        return self.rows[idx[0]] if idx and idx[0]<len(self.rows) else None
    def refresh(self):
        old=self.current();old=old['digest'] if old else None
        def done(result):
            self.rows,cached=result;self.listbox.delete(0,'end')
            for i,r in enumerate(self.rows):
                self.listbox.insert('end',f"{r['name']}  ·  {r['size']/1024:.1f} KiB"+('  ·  lokal verfügbar' if r['digest'] in cached else ''))
                if r['digest']==old:self.listbox.selection_set(i)
            self.status.set(f'{len(self.rows)} Datei(en) · {len(cached)} lokal verfügbar')
        self.job(lambda:(self.cache.list(self.cid,self.rid,self.kind,self.online),self.cache.cached_ids(self.cid,self.rid,self.kind)),done)
    def upload(self):
        file=filedialog.askopenfilename(parent=self.win,title='Datei ausdrücklich freigeben',filetypes=[(self.kind.upper(),'*.pdf' if self.kind=='pdf' else '*.csl')]);
        if not file:return
        if not messagebox.askyesno('Freigabe bestätigen',Path(file).name+' für alle Leseberechtigten dieser Sammlung freigeben?\nNur synthetische Pilotdaten verwenden.',parent=self.win):return
        self.job(lambda:self.cache.upload(self.cid,self.rid,self.kind,file),lambda _:self.refresh())
    def remove(self):
        row=self.current()
        if not row or not messagebox.askyesno('PDF-Freigabe entziehen',row['name']+' aus der gemeinsamen Referenz entfernen?\nBereits exportierte Kopien können nicht zurückgerufen werden.',parent=self.win):return
        self.job(lambda:self.cache.remove(self.cid,self.rid,self.kind,row['digest']),lambda _:self.refresh())
    def download(self,mode):
        row=self.current()
        if not row:return
        if mode=='open' and not messagebox.askyesno('Externer PDF-Viewer','Die Datei wird für den Standard-Viewer temporär materialisiert. Nur vertrauenswürdige Test-PDFs öffnen. Fortfahren?',parent=self.win):return
        if mode=='save':
            if not messagebox.askyesno('Externe Kopie','Eine bewusst exportierte Datei kann nach einem Rechteentzug nicht zurückgerufen werden. Fortfahren?',parent=self.win):return
            file=filedialog.asksaveasfilename(parent=self.win,initialfile=Path(row['name']).name,defaultextension='.'+self.kind,filetypes=[(self.kind.upper(),'*.'+self.kind)])
            if not file:return
        def done(result):
            name,raw=result
            if mode=='save':Path(file).write_bytes(raw)
            elif mode=='open':
                self.viewer_dir.mkdir(parents=True,exist_ok=True);target=self.viewer_dir/(row['digest']+'.pdf');target.write_bytes(raw)
                if sys.platform=='win32':os.startfile(str(target))
                elif sys.platform=='darwin':subprocess.Popen(['open',str(target)])
                else:subprocess.Popen(['xdg-open',str(target)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            self.refresh()
        self.job(lambda:self.cache.download(self.cid,self.rid,self.kind,row['digest'],self.online),done)
    def close(self):
        if self.busy:return
        self.win.grab_release();self.win.destroy();self.on_close()
