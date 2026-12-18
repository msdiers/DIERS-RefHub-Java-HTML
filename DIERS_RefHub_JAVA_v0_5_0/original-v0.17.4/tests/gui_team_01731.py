"""Real Tk widgets + HTTP under Xvfb; modal input/confirmation is injected.
Run: PYTHONPATH=. xvfb-run -a python tests/gui_team_01731.py
"""
import tempfile,threading,uuid,sys,time,tkinter as tk
from tkinter import ttk,simpledialog,messagebox
from unittest.mock import patch
from pathlib import Path
from refhub_team import TeamStore,make_server
from refhub_team_client import TeamClient,main,modal_active
with tempfile.TemporaryDirectory() as t:
 p=Path(t);store=TeamStore(p/'server.db');uid,tok=store.create_user('A');bid,btok=store.create_user('B');server=make_server(store,0);port=server.server_port;threading.Thread(target=server.serve_forever,daemon=True).start();url=f'http://127.0.0.1:{port}';c=TeamClient(url,tok);b=TeamClient(url,btok);cid=c.create_collection('Pilot');rid=str(uuid.uuid4());c.put_ref(cid,rid,{'title':'original'},0);c.share(cid,bid,'editor');servers=[server]
 root=tk.Tk(); errors=[]; successes=[]; dialogs=[]
 def conflict_dialog(*args,**kwargs):
  dialogs.append(args);return False
 def fail(*args):errors.append(str(args));root.destroy()
 root.report_callback_exception=lambda *args:fail(*args)
 def wait(pred,fn,deadline=None):
  deadline=deadline or time.monotonic()+14
  if pred():fn()
  elif time.monotonic()>deadline:fail('timeout',fn.__name__)
  else:root.after(50,lambda:wait(pred,fn,deadline))
 def start():
  frame=root.winfo_children()[0]; widgets=frame.winfo_children();entries=[w for w in widgets if isinstance(w,ttk.Entry) and not isinstance(w,ttk.Combobox)];buttons={w.cget('text'):w for w in widgets if isinstance(w,ttk.Button)};lst=next(w for w in widgets if isinstance(w,tk.Listbox));combo=[w for w in widgets if isinstance(w,ttk.Combobox)][1];status=next(w for w in widgets if isinstance(w,ttk.Label) and int(w.grid_info().get('row',-1))==4)
  def stat():return str(root.getvar(status.cget('textvariable')))
  def edit_button():lst.selection_set(0);buttons['Titel bearbeiten / Edit title'].invoke()
  entries[0].insert(0,url);entries[2].insert(0,tok);buttons['Connect / Verbinden'].invoke()
  def dropdown():
   lst.selection_set(0);combo.focus_set();root.update();assert lst.curselection()==(0,);combo.set('Titel bearbeiten / Edit title');combo.event_generate('<<ComboboxSelected>>');wait(lambda:lst.size()==1 and 'edited' in lst.get(0),button)
  def button():
   edit_button();wait(lambda:lst.size()==1 and 'second' in lst.get(0),conflict)
  def conflict():
   assert c.references(cid)[0]['data']['title']=='second';successes.append('dropdown + direct edit button');b.put_ref(cid,rid,{'title':'remote'},3);edit_button();wait(lambda:len(dialogs)==1 and 'Konflikte: 0' in stat() and lst.size()==1 and 'remote' in lst.get(0),resolve)
  def resolve():
   assert c.references(cid)[0]['data']['title']=='remote';assert 'stale local' in dialogs[0][1] and 'remote' in dialogs[0][1];offline()
  def offline():
   successes.append('stale edit + automatic conflict dialog + keep server');root.tk.call('ttk::combobox::Post',combo._w);assert modal_active(root);
   try:root.grab_current()
   except KeyError as e:assert e.args==('popdown',)
   else:raise AssertionError('original KeyError not reproduced')
   server.shutdown();server.server_close();root.after(6500,unpost)
  def unpost():
   root.tk.call('ttk::combobox::Unpost',combo._w);assert not modal_active(root);successes.append('real popdown KeyError reproduced; heartbeat survives');wait(lambda:stat().startswith('Offline'),offline_edit)
  def offline_edit():
   edit_button();wait(lambda:'Offen: 1' in stat() and lst.size()==1 and 'offline GUI' in lst.get(0) and 'lokal' in lst.get(0),reconnect)
  def reconnect():
   replacement=make_server(store,port);servers.append(replacement);threading.Thread(target=replacement.serve_forever,daemon=True).start();wait(lambda:stat().startswith('Online') and 'Offen: 0' in stat() and lst.size()==1 and 'offline GUI' in lst.get(0),delete)
  def delete():
   assert c.references(cid)[0]['data']['title']=='offline GUI';successes.append('heartbeat + offline edit + automatic reconnect');lst.selection_set(0);combo.set('Referenz löschen / Delete reference');combo.event_generate('<<ComboboxSelected>>');wait(lambda:stat().startswith('Online') and 'Offen: 0' in stat() and lst.size()==0,finish)
  def finish():
   assert c.references(cid)==[];successes.append('confirmed delete');root.destroy()
  wait(lambda:lst.size()==1,dropdown)
 root.after(100,start);root.after(55000,lambda:fail('global timeout'))
 try:
  with patch('tkinter.Tk',return_value=root),patch.object(simpledialog,'askstring',side_effect=['edited','second','stale local','offline GUI']),patch.object(messagebox,'askyesnocancel',side_effect=conflict_dialog),patch.object(messagebox,'askyesno',return_value=True),patch.object(messagebox,'showwarning',side_effect=AssertionError('unexpected warning')),patch.object(sys,'argv',['client','--profile',str(p/'client')]):main()
 finally:
  for srv in servers:srv.shutdown();srv.server_close()
 assert len(successes)==5 and not errors,(successes,errors)
 for success in successes:print('GUI '+success+': PASS')
