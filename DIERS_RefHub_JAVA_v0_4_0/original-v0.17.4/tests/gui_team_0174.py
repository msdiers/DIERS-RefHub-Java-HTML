"""Two independent Tkinter clients against real HTTP. Run with xvfb-run on Linux.
Widget actions are scripted, file pickers and confirmation responses injected.
"""
import multiprocessing as mp, tempfile, time, threading, uuid, traceback
from pathlib import Path
from refhub_team import TeamStore,make_server
from refhub_team_client import TeamClient
from refhub_vendor.pypdf import PdfWriter


def gui_worker(pipe,url,token,profile,pdf):
    import sys, tkinter as tk
    from tkinter import ttk,simpledialog,messagebox,filedialog
    from unittest.mock import patch
    from refhub_team_client import main
    root=tk.Tk();next_title=[''];errors=[]
    def failure(*args):errors.append(str(args));pipe.send(('error',str(args)));root.destroy()
    root.report_callback_exception=failure
    def descend(w):
        yield w
        for x in w.winfo_children():yield from descend(x)
    def setup():
        frame=root.winfo_children()[0];widgets=frame.winfo_children();entries=[w for w in widgets if isinstance(w,ttk.Entry) and not isinstance(w,ttk.Combobox)];lst=next(w for w in widgets if isinstance(w,tk.Listbox));status=next(w for w in widgets if isinstance(w,ttk.Label) and int(w.grid_info().get('row',-1))==4)
        def button(text,window=frame):
            b=next(w for w in descend(window) if isinstance(w,ttk.Button) and w.cget('text')==text);assert str(b.cget('state'))!='disabled',text+' disabled';b.invoke()
        entries[0].insert(0,url);entries[2].insert(0,token);button('Connect / Verbinden')
        def command_loop():
            try:
                if pipe.poll():
                    cmd,args=pipe.recv();result=None
                    if cmd=='state':result={'status':root.getvar(status.cget('textvariable')),'rows':list(lst.get(0,'end')),'selection':lst.curselection()}
                    elif cmd=='select':lst.selection_clear(0,'end');lst.selection_set(args[0]);lst.activate(args[0])
                    elif cmd=='edit':next_title[0]=args[0];lst.selection_set(0);button('Titel bearbeiten / Edit title')
                    elif cmd=='assets':lst.selection_set(0);button('Team-PDFs / PDFs')
                    elif cmd in ('asset_state','asset_select','asset_click'):
                        win=next(w for w in root.winfo_children() if isinstance(w,tk.Toplevel));asset_list=next(w for w in descend(win) if isinstance(w,tk.Listbox));buttons={w.cget('text'):str(w.cget('state')) for w in descend(win) if isinstance(w,ttk.Button)}
                        if cmd=='asset_state':result={'rows':list(asset_list.get(0,'end')),'buttons':buttons}
                        elif cmd=='asset_select':asset_list.selection_set(args[0]);asset_list.event_generate('<<ListboxSelect>>')
                        else:button(args[0],win)
                    elif cmd=='quit':pipe.send(('ok',None));root.destroy();return
                    else:raise ValueError(cmd)
                    pipe.send(('ok',result))
                root.after(30,command_loop)
            except Exception as exc:pipe.send(('error',traceback.format_exc()));root.destroy()
        root.after(30,command_loop)
    root.after(100,setup)
    with patch('tkinter.Tk',return_value=root),patch.object(simpledialog,'askstring',side_effect=lambda *a,**k:next_title[0]),patch.object(messagebox,'askyesno',return_value=True),patch.object(messagebox,'showwarning',side_effect=AssertionError('unexpected warning')),patch.object(filedialog,'askopenfilename',return_value=pdf),patch.object(sys,'argv',['client','--profile',profile]):main()


def main():
    ctx=mp.get_context('spawn')
    with tempfile.TemporaryDirectory() as t:
        p=Path(t);pdf=p/'test.pdf';w=PdfWriter();w.add_blank_page(120,120)
        with pdf.open('wb') as f:w.write(f)
        store=TeamStore(p/'server.db');a,at=store.create_user('A');b,bt=store.create_user('B');server=make_server(store,0);port=server.server_port;threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{port}';api=TeamClient(url,at);cid=api.create_collection('Pilot');rid=str(uuid.uuid4());api.put_ref(cid,rid,{'title':'original'},0);api.share(cid,b,'editor');procs=[];servers=[server]
        def spawn(name,token):
            parent,child=ctx.Pipe();proc=ctx.Process(target=gui_worker,args=(child,url,token,str(p/name),str(pdf)));proc.start();child.close();procs.append((proc,parent));return parent
        A=spawn('A',at);B=spawn('B',bt)
        def ask(c,cmd,*args):
            c.send((cmd,args));assert c.poll(15),'client response timeout';status,result=c.recv();assert status=='ok',result;return result
        def wait(c,cmd,pred,timeout=18):
            until=time.monotonic()+timeout;last=None
            while time.monotonic()<until:
                last=ask(c,cmd)
                if pred(last):return last
                time.sleep(.15)
            raise AssertionError('timeout: '+str(last))
        def state(c,pred):return wait(c,'state',pred)
        def has_title(s,title):return bool(s['rows']) and s['rows'][0].startswith(title+' |')
        try:
            for c in (A,B):state(c,lambda s:has_title(s,'original') and s['status'].startswith('Online'))
            ask(A,'select',0);ask(B,'edit','online edit B');state(B,lambda s:has_title(s,'online edit B'));result=state(A,lambda s:has_title(s,'online edit B'));assert tuple(result['selection'])==(0,),result
            print('GUI two actual clients, online automatic pull, selection preserved: PASS',flush=True)
            ask(A,'assets');wait(A,'asset_state',lambda s:s['buttons']['Datei freigeben']!='disabled');ask(A,'asset_click','Datei freigeben');wait(A,'asset_state',lambda s:len(s['rows'])==1 and s['buttons']['Schließen']!='disabled');ask(A,'asset_click','Schließen')
            # Reader can retrieve/cache but cannot share or remove.
            api.share(cid,b,'reader');time.sleep(6);ask(B,'assets');result=wait(B,'asset_state',lambda s:len(s['rows'])==1 and s['buttons']['Schließen']!='disabled');assert result['buttons']['Datei freigeben']=='disabled',result
            ask(B,'asset_select',0);wait(B,'asset_state',lambda s:s['buttons']['Offline verfügbar machen']!='disabled');ask(B,'asset_click','Offline verfügbar machen');wait(B,'asset_state',lambda s:'lokal verfügbar' in s['rows'][0] and s['buttons']['Schließen']!='disabled');ask(B,'asset_click','Schließen');print('GUI explicit PDF share + Reader cache and write restriction: PASS',flush=True)
            api.share(cid,b,'editor');time.sleep(6);server.shutdown();server.server_close();state(A,lambda s:s['status'].startswith('Offline'));state(B,lambda s:s['status'].startswith('Offline'))
            ask(B,'assets');wait(B,'asset_state',lambda s:len(s['rows'])==1 and 'lokal verfügbar' in s['rows'][0] and s['buttons']['Schließen']!='disabled');ask(B,'asset_click','Schließen');print('GUI cached PDF available while server stopped: PASS',flush=True)
            ask(B,'edit','offline edit B');state(B,lambda s:has_title(s,'offline edit B') and 'Offen: 1' in s['status']);assert has_title(ask(A,'state'),'online edit B')
            replacement=make_server(store,port);servers.append(replacement);threading.Thread(target=replacement.serve_forever,daemon=True).start();state(B,lambda s:s['status'].startswith('Online') and 'Offen: 0' in s['status'] and has_title(s,'offline edit B'));state(A,lambda s:s['status'].startswith('Online') and has_title(s,'offline edit B'));print('GUI automatic reconnect upload AND remote pull on second client: PASS',flush=True)
            api.revoke(cid,b);state(B,lambda s:not s['rows']);print('GUI automatic revocation of collection: PASS',flush=True)
        finally:
            for proc,conn in procs:
                if proc.is_alive():
                    try:ask(conn,'quit')
                    except Exception:pass
                proc.join(3)
                if proc.is_alive():proc.terminate();proc.join(3)
                conn.close()
            for srv in servers:srv.shutdown();srv.server_close()

if __name__=='__main__':main()
