"""Minimal local development server for RefHub prototype v0.16.6 (Python standard library plus bundled pypdf)."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote, quote, parse_qs, urlencode, urljoin
from urllib.request import Request, urlopen
from urllib.error import HTTPError, URLError
import json
import zipfile
import sqlite3
from datetime import datetime, timezone
import os
import re
import threading
import unicodedata
import socket
import webbrowser
import subprocess
import sys
import uuid
import shutil
import hashlib
import time
from contextlib import contextmanager, closing
import xml.etree.ElementTree as ET
import html as html_module
import ipaddress
import ssl
from html.parser import HTMLParser
from difflib import SequenceMatcher
from io import BytesIO
from refhub_word_export import make_docx, WordExportError
from refhub_csl import styles as csl_styles
import refhub_csl
import refhub_style_manager as style_manager
from refhub_word_live import find_references, render_document, STYLES
from refhub_pdf_export import make_pdf
from refhub_clinical_reporting import project_report
from refhub_clinical import list_schemas, save_schema, delete_schema, reactivate_schema, list_evaluations, save_evaluation, delete_evaluation, list_audit, list_projects, save_project, list_consensus, save_consensus, list_consensus_history, ValidationError
# The bundled pypdf library uses absolute `pypdf.*` imports internally.
# Add its vendor directory to the module search path before importing it.
# This must also work when no system-wide pypdf package is installed.
sys.path.insert(0, str(Path(__file__).resolve().parent / 'refhub_vendor'))
from pypdf import PdfReader
from urllib.request import build_opener, HTTPRedirectHandler

BASE = Path(__file__).resolve().parent
PORT = 8850
ALTERNATE_PORTS = (8851, 8852, 8853, 8854)
HTML = BASE / 'DIERS_RefHub_v0_16_6.html'
# A shared, per-Windows-user storage location independent from the release directory.
# Override for isolated tests or portable evaluation: REFHUB_DATA_DIR.
def default_data_directory():
    override = os.environ.get('REFHUB_DATA_DIR', '').strip()
    if override:
        return Path(override).expanduser().resolve()
    if os.name == 'nt':
        appdata = os.environ.get('LOCALAPPDATA')
        if not appdata:
            raise RuntimeError('LOCALAPPDATA konnte nicht ermittelt werden.')
        return Path(appdata) / 'DIERS RefHub'
    return Path(os.environ.get('XDG_DATA_HOME', str(Path.home() / '.local' / 'share'))) / 'DIERS RefHub'

DATA_DIR = default_data_directory()
refhub_csl.USER_STYLE_DIR = DATA_DIR / "CitationStyles"
PDF_BASE = DATA_DIR / 'RefHub_PDFs'
PDF_INDEX = DATA_DIR / 'RefHub_PDFs_index.json'
SQLITE_DB = DATA_DIR / 'RefHub_library.sqlite3' 
SQLITE_LOCK = threading.RLock()
SCHEMA_BACKUP_LOCK = threading.RLock()
SCHEMA_VERSION = 7

# This is only called on first installation; all later versions use DATA_DIR.
def migrate_legacy_storage(old_directory, new_directory=None):
    source=Path(old_directory).expanduser().resolve()
    destination=Path(new_directory or DATA_DIR).expanduser().resolve()
    src_db=source/'RefHub_library.sqlite3'
    dst_db=destination/'RefHub_library.sqlite3'
    if not src_db.is_file():
        raise FileNotFoundError('Im gewählten Ordner wurde keine RefHub_library.sqlite3 gefunden.')
    if dst_db.exists():
        raise FileExistsError('Im festen Datenverzeichnis existiert bereits eine Datenbank. Sie wird nicht überschrieben.')
    if source==destination:
        return {'migrated':False,'reason':'identical'}
    # Validate prior to copying; fail without modifying the destination on invalid database.
    with closing(sqlite3.connect(f'file:{src_db.as_posix()}?mode=ro',uri=True)) as previous:
        ok=previous.execute('PRAGMA quick_check').fetchone()[0]
        if ok!='ok': raise ValueError('Die bisherige SQLite-Datenbank ist nicht konsistent: '+str(ok))
        tables={row[0] for row in previous.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if 'references_library' not in tables or 'app_state' not in tables:
            raise ValueError('Die ausgewählte Datei ist keine unterstützte RefHub-Bibliothek.')
        attachment_count=previous.execute('SELECT COUNT(*) FROM attachment_index').fetchone()[0] if 'attachment_index' in tables else 0
    if attachment_count and not (source/'RefHub_PDFs').is_dir():
        raise FileNotFoundError('Die Datenbank enthält PDF-Zuordnungen, aber RefHub_PDFs fehlt im gewählten Ordner.')
    destination.mkdir(parents=True,exist_ok=True)
    source_pdf=source/'RefHub_PDFs'
    dest_pdf=destination/'RefHub_PDFs'
    old_index=source/'RefHub_PDFs_index.json'
    dest_index=destination/'RefHub_PDFs_index.json'
    # Recovery from an interrupted migration: an earlier attempt may have
    # installed PDFs before Windows blocked the final SQLite rename.
    # Never overwrite unexpected or changed destination files.
    def same_file(a, b):
        if a.stat().st_size != b.stat().st_size:
            return False
        def digest(path):
            h = hashlib.sha256()
            with path.open('rb') as stream:
                for block in iter(lambda: stream.read(1024 * 1024), b''):
                    h.update(block)
            return h.digest()
        return digest(a) == digest(b)

    reuse_existing_pdfs = False
    if dest_pdf.exists():
        if not dest_pdf.is_dir():
            raise FileExistsError('Am Ziel ist RefHub_PDFs keine Verzeichnisstruktur. Bitte nicht automatisch überschreiben.')
        existing = [p for p in dest_pdf.rglob('*') if p.is_file()]
        if existing:
            if not source_pdf.is_dir():
                raise FileExistsError('Im Datenverzeichnis liegen PDFs, im Quellordner jedoch nicht. Import aus Sicherheitsgründen abgebrochen.')
            src_files = {p.relative_to(source_pdf) for p in source_pdf.rglob('*') if p.is_file()}
            dst_files = {p.relative_to(dest_pdf) for p in existing}
            if src_files != dst_files or not all(same_file(source_pdf / rel, dest_pdf / rel) for rel in src_files):
                raise FileExistsError('Am Ziel liegen PDF-Dateien, die nicht exakt dem gewählten Quellordner entsprechen. Keine Datei wurde überschrieben.')
            reuse_existing_pdfs = True
    if old_index.is_file() and dest_index.exists() and not same_file(old_index, dest_index):
        raise FileExistsError('Am Ziel existiert ein abweichender PDF-Index. Es wurde nichts überschrieben.')
    # Stage all files first; the database is installed LAST so a partial copy
    # cannot make the application mistake an incomplete migration for success.
    staging=destination/'.refhub_import_pending'
    if staging.exists(): shutil.rmtree(staging)
    staging.mkdir()
    try:
        if source_pdf.is_dir():
            shutil.copytree(source_pdf,staging/'RefHub_PDFs')
        if old_index.is_file():
            shutil.copy2(old_index,staging/'RefHub_PDFs_index.json')
        temp=staging/'RefHub_library.sqlite3'
        with closing(sqlite3.connect(str(src_db))) as previous, closing(sqlite3.connect(str(temp))) as target:
            previous.backup(target) # Also handles committed changes in legacy WAL files.
        # IMPORTANT: sqlite3.Connection as a context manager does NOT close the database.
        # Close the connection before moving its file on Windows (WinError 32).
        with closing(sqlite3.connect(str(temp))) as db:
            count=db.execute('SELECT COUNT(*) FROM references_library').fetchone()[0]
        if (staging/'RefHub_PDFs').is_dir() and not reuse_existing_pdfs:
            if dest_pdf.exists(): dest_pdf.rmdir() # only if empty
            os.replace(staging/'RefHub_PDFs',dest_pdf)
        if (staging/'RefHub_PDFs_index.json').is_file() and not dest_index.exists():
            os.replace(staging/'RefHub_PDFs_index.json',dest_index)
        os.replace(temp,dst_db)
    finally:
        if staging.exists():shutil.rmtree(staging)
    return {'migrated':True,'refs':count,'source':str(source),'destination':str(destination)}


def setup_data_directory(interactive=True):
    # If the fixed location is already populated, NEVER import from a version folder.
    if SQLITE_DB.is_file():
        return {'migrated':False,'existing':True}
    # If a database was placed next to the program, migration needs no UI.
    if (BASE/'RefHub_library.sqlite3').is_file():
        return migrate_legacy_storage(BASE)
    if not interactive:
        DATA_DIR.mkdir(parents=True,exist_ok=True)
        return {'migrated':False,'existing':False}
    if os.name=='nt':
        try:
            import tkinter as tk
            from tkinter import filedialog, messagebox
            root=tk.Tk();root.withdraw();root.attributes('-topmost', True)
            try:
                choice=messagebox.askyesno('DIERS RefHub v0.12.6 – Datenübernahme',
                    'Beim ersten Start kann deine Bibliothek aus v0.8.1 einmalig übernommen werden.\n\n'
                    'Möchtest du den Ordner deiner bisherigen RefHub-Installation auswählen?\n\n'
                    'Ja: bisherigen Ordner auswählen\nNein: mit neuer, leerer Bibliothek starten.',parent=root)
                if choice:
                    folder=filedialog.askdirectory(title='Ordner mit RefHub_library.sqlite3 auswählen',parent=root)
                    if not folder:
                        raise RuntimeError('Die Übernahme wurde abgebrochen. Es wurden keine Daten verändert.')
                    result=migrate_legacy_storage(folder)
                    messagebox.showinfo('Datenübernahme erfolgreich',
                        f"{result['refs']} Referenzen übernommen.\n\nNeuer fester Datenordner:\n{DATA_DIR}",parent=root)
                    return result
            finally: root.destroy()
        except ImportError as exc:
            print(f'Dateidialog nicht verfügbar: {exc}',flush=True)
    DATA_DIR.mkdir(parents=True,exist_ok=True)
    return {'migrated':False,'existing':False}


def ensure_pre_migration_backup():
    """Create one consistent, verified SQLite backup *before* modifying an old schema.

    Attachments remain untouched and are NOT included. The file is stored outside
    the application directory, and backing up must succeed before migrating.
    """
    with SCHEMA_BACKUP_LOCK:
        if not SQLITE_DB.is_file() or SQLITE_DB.stat().st_size == 0:
            return None
        with closing(sqlite3.connect(str(SQLITE_DB), timeout=15)) as source:
            current = source.execute('PRAGMA user_version').fetchone()[0]
            if current >= SCHEMA_VERSION:
                return None
            tables = {row[0] for row in source.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
            if not tables:
                return None
            backups = SQLITE_DB.parent / 'Backups'
            backups.mkdir(parents=True, exist_ok=True)
            stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
            backup = backups / f'RefHub_before_schema_{current}_to_{SCHEMA_VERSION}_{stamp}_{uuid.uuid4().hex[:8]}.sqlite3'
            temporary = backups / (backup.name + '.pending')
            try:
                with closing(sqlite3.connect(str(temporary), timeout=15)) as target:
                    source.backup(target)
                with closing(sqlite3.connect(str(temporary), timeout=15)) as check:
                    result=check.execute('PRAGMA integrity_check').fetchone()[0]
                    if result != 'ok':
                        raise RuntimeError('Datenbanksicherung ist inkonsistent: ' + str(result))
                    if check.execute('PRAGMA user_version').fetchone()[0] != current:
                        raise RuntimeError('Versionsabweichung in der Datenbanksicherung')
                os.replace(temporary, backup)
                print('Sicherung vor Datenbankmigration: ' + str(backup), flush=True)
                return backup
            finally:
                temporary.unlink(missing_ok=True)


@contextmanager
def storage_connect():
    ensure_pre_migration_backup()
    db = sqlite3.connect(SQLITE_DB, timeout=10)
    db.execute('''CREATE TABLE IF NOT EXISTS library_snapshots (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        saved_at TEXT NOT NULL,
        payload TEXT NOT NULL,
        refs_count INTEGER NOT NULL,
        groups_count INTEGER NOT NULL
    )''')
    db.execute('''CREATE TABLE IF NOT EXISTS app_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)''')
    db.execute('''CREATE TABLE IF NOT EXISTS references_library (
        id TEXT PRIMARY KEY, sequence INTEGER NOT NULL UNIQUE, title TEXT NOT NULL,
        doi TEXT, data_json TEXT NOT NULL, changed_at TEXT NOT NULL
    )''')
    db.execute('''CREATE TABLE IF NOT EXISTS groups_library (name TEXT PRIMARY KEY)''')
    db.execute('''CREATE TABLE IF NOT EXISTS attachment_index (
        id TEXT PRIMARY KEY, ref_id TEXT NOT NULL, filename TEXT NOT NULL UNIQUE,
        original_filename TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL
    )''')
    # SQLite schema migrations must be additive, transaction-safe, and never erase user data.
    current = db.execute('PRAGMA user_version').fetchone()[0]
    if current > SCHEMA_VERSION:
        db.close()
        raise RuntimeError('Diese Bibliothek verwendet ein neueres Datenbankschema. Bitte eine passende RefHub-Version verwenden.')
    if current < 1:
        db.execute('CREATE INDEX IF NOT EXISTS idx_refs_doi ON references_library(doi)')
        db.execute('CREATE INDEX IF NOT EXISTS idx_pdf_ref ON attachment_index(ref_id)')
        db.execute('PRAGMA user_version=1')
        db.commit()
    if current < 2:
        db.execute('''CREATE TABLE IF NOT EXISTS smart_groups (
            id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, definition TEXT NOT NULL,
            changed_at TEXT NOT NULL
        )''')
        db.execute('PRAGMA user_version=2')
        db.commit()
    if current < 3:
        db.execute('''CREATE TABLE IF NOT EXISTS combination_groups (
            id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE,
            definition TEXT NOT NULL, changed_at TEXT NOT NULL
        )''')
        db.execute('PRAGMA user_version=3')
        db.commit()
    if current < 4:
        db.execute('''CREATE TABLE IF NOT EXISTS evaluation_schemas (
            id TEXT PRIMARY KEY, name TEXT NOT NULL, definition TEXT NOT NULL,
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        )''')
        db.execute('''CREATE TABLE IF NOT EXISTS clinical_evaluations (
            id TEXT PRIMARY KEY, ref_id TEXT NOT NULL, schema_id TEXT NOT NULL,
            evaluator TEXT NOT NULL, values_json TEXT NOT NULL,
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
            FOREIGN KEY (ref_id) REFERENCES references_library(id)
        )''')
        db.execute('CREATE INDEX IF NOT EXISTS idx_clinical_eval_ref ON clinical_evaluations(ref_id)')
        db.execute('PRAGMA user_version=4')
        db.commit()
    if current < 5:
        if 'archived_at' not in {row[1] for row in db.execute('PRAGMA table_info(evaluation_schemas)')} :
            db.execute('ALTER TABLE evaluation_schemas ADD COLUMN archived_at TEXT DEFAULT NULL')
        db.execute('PRAGMA user_version=5')
        db.commit()
    if current < 6:
        db.execute('''CREATE TABLE IF NOT EXISTS clinical_audit (
            id TEXT PRIMARY KEY, assessment_id TEXT NOT NULL, action TEXT NOT NULL,
            snapshot_json TEXT NOT NULL, changed_at TEXT NOT NULL
        )''')
        db.execute('CREATE INDEX IF NOT EXISTS idx_clinical_audit_assessment ON clinical_audit(assessment_id)')
        db.execute('PRAGMA user_version=6')
        db.commit()
    if current < 7:
        db.execute('''CREATE TABLE IF NOT EXISTS clinical_projects (id TEXT PRIMARY KEY,name TEXT NOT NULL,description TEXT NOT NULL,created_at TEXT NOT NULL)''')
        if 'project_id' not in {row[1] for row in db.execute('PRAGMA table_info(clinical_evaluations)')}:
            db.execute("ALTER TABLE clinical_evaluations ADD COLUMN project_id TEXT NOT NULL DEFAULT ''")
        db.execute('CREATE INDEX IF NOT EXISTS idx_clinical_project ON clinical_evaluations(project_id,ref_id,schema_id)')
        db.execute('''CREATE TABLE IF NOT EXISTS clinical_consensus (id TEXT PRIMARY KEY,project_id TEXT NOT NULL DEFAULT '',ref_id TEXT NOT NULL,schema_id TEXT NOT NULL,decision TEXT NOT NULL,rationale TEXT NOT NULL,resolved_by TEXT NOT NULL,assessment_ids TEXT NOT NULL,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(project_id,ref_id,schema_id))''')
        db.execute('''CREATE TABLE IF NOT EXISTS clinical_consensus_history (id TEXT PRIMARY KEY,consensus_id TEXT NOT NULL,snapshot_json TEXT NOT NULL,changed_at TEXT NOT NULL)''')
        db.execute('PRAGMA user_version=7')
        db.commit()
    try:
        yield db
        db.commit()
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


def get_live_library(word_identity=False):
    with SQLITE_LOCK, storage_connect() as db:
        initialized=db.execute("SELECT value FROM app_state WHERE key='initialized'").fetchone()
        if not initialized:return {'initialized':False}
        records=[json.loads(x[0]) for x in db.execute('SELECT data_json FROM references_library ORDER BY sequence')]
        groups=[x[0] for x in db.execute('SELECT name FROM groups_library ORDER BY rowid')]
        nextseq=db.execute("SELECT value FROM app_state WHERE key='next_sequence'").fetchone()
        templates=db.execute("SELECT value FROM app_state WHERE key='custom_field_templates'").fetchone()
        sets=db.execute("SELECT value FROM app_state WHERE key='group_sets'").fetchone()
        identity = {}
        if word_identity:
            row=db.execute("SELECT value FROM app_state WHERE key='word_library_id'").fetchone()
            library_id=row[0] if row else uuid.uuid4().hex
            if not row:db.execute("INSERT INTO app_state(key,value) VALUES('word_library_id',?)",(library_id,))
            identity={'libraryId':library_id}
        return {**identity,'initialized':True,'refs':records,'groups':groups,'nextSequence':int(nextseq[0]) if nextseq else 1,'fieldTemplates':json.loads(templates[0]) if templates else [],'groupSets':json.loads(sets[0]) if sets else []}


def _field_template_name(t):
    return t if isinstance(t,str) else t.get('name','') if isinstance(t,dict) else ''


def _valid_field_template(t):
    if isinstance(t,str):return bool(t.strip()) and len(t)<=100
    if not isinstance(t,dict):return False
    name=t.get('name'); kind=t.get('type','text'); opts=t.get('options',[])
    if not isinstance(name,str) or not name.strip() or len(name)>100:return False
    if kind not in ('text','date','number','boolean','select') or not isinstance(opts,list) or len(opts)>30:return False
    if any(not isinstance(o,str) or not o.strip() or len(o)>200 for o in opts):return False
    if len(set(opts))!=len(opts):return False
    return kind!='select' or bool(opts)


def save_live_library(obj, initialize=False):
    refs=obj.get('refs'); groups=obj.get('groups'); nextseq=obj.get('nextSequence')
    templates=obj.get('fieldTemplates',None)
    sets=obj.get('groupSets',None)
    if sets is not None:
        if not isinstance(sets,list) or len(sets)>150 or any(not isinstance(s,dict) or not isinstance(s.get('id'),str) or not s['id'] or not isinstance(s.get('name'),str) or not s['name'].strip() or len(s['name'])>100 or not isinstance(s.get('groups'),list) for s in sets):raise ValueError('Ungültige Group Sets')
        if len({s['id'] for s in sets})!=len(sets) or len({s['name'].casefold() for s in sets})!=len(sets):raise ValueError('Doppelte Group Sets')
    if templates is not None:
        if (not isinstance(templates,list) or len(templates)>100 or any(not _valid_field_template(t) for t in templates) or len({_field_template_name(t).casefold() for t in templates})!=len(templates)):
            raise ValueError('Ungültige Feldvorlagen')
    if not isinstance(refs,list) or not isinstance(groups,list) or not isinstance(nextseq,int) or nextseq<1: raise ValueError('Ungültige Bibliotheksstruktur')
    if len(refs)>100000 or len(groups)>5000:raise ValueError('Maximale Bibliotheksgröße überschritten')
    if any(not isinstance(g,str) or not g or len(g)>250 for g in groups) or len(set(groups))!=len(groups):raise ValueError('Ungültige Gruppennamen')
    if sets is not None:
        members=[g for s in sets for g in s['groups']]
        if any(not isinstance(g,str) or g not in groups for g in members) or len(members)!=len(set(members)):raise ValueError('Ungültige Gruppenzuordnung in Group Sets')
    if any(not isinstance(r,dict) or not isinstance(r.get('id'),str) or not r.get('id') or not isinstance(r.get('sequence'),int) or r['sequence']<=0 for r in refs):raise ValueError('Ungültige Referenz')
    if len({r['id'] for r in refs})!=len(refs) or len({r['sequence'] for r in refs})!=len(refs):raise ValueError('Doppelte ID oder Laufnummer')
    nextseq=max(nextseq,1,*(r['sequence']+1 for r in refs))
    now=datetime.now(timezone.utc).isoformat(timespec='seconds')
    with SQLITE_LOCK, storage_connect() as db:
        if initialize and db.execute("SELECT value FROM app_state WHERE key='initialized'").fetchone():raise ValueError('Datenbank bereits initialisiert. Kein erneuter Import zulässig.')
        if not initialize and not db.execute("SELECT value FROM app_state WHERE key='initialized'").fetchone():raise ValueError('Zunächst die Datenbank initialisieren')
        # Upsert only changed references; retaining timestamps and avoiding pointless rewrites.
        old_groups=[row[0] for row in db.execute('SELECT name FROM groups_library ORDER BY rowid')]
        if groups!=old_groups:
            db.execute('DELETE FROM groups_library')
            db.executemany('INSERT INTO groups_library(name) VALUES (?)',[(g,) for g in groups])
        old={row[0]:(row[1],row[2]) for row in db.execute('SELECT id, sequence, data_json FROM references_library')}
        incoming={r['id'] for r in refs}
        removed=old.keys()-incoming
        if removed:
            db.executemany('DELETE FROM references_library WHERE id=?',[(i,) for i in removed])
        changed=[]
        for r in refs:
            encoded=json.dumps(r,ensure_ascii=False,sort_keys=True,separators=(',',':'))
            previous=old.get(r['id'])
            if previous is None or previous[0]!=r['sequence'] or json.loads(previous[1])!=r:
                changed.append((r['id'],r['sequence'],str(r.get('title') or ''),str(r.get('doi') or ''),encoded,now))
        if changed:
            db.executemany("""INSERT INTO references_library(id,sequence,title,doi,data_json,changed_at)
                VALUES(?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
                sequence=excluded.sequence,title=excluded.title,doi=excluded.doi,data_json=excluded.data_json,changed_at=excluded.changed_at""",changed)
        if sets is not None:
            db.execute("INSERT INTO app_state(key,value) VALUES('group_sets',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",(json.dumps(sets,ensure_ascii=False),))
        if templates is not None:
            db.execute("INSERT INTO app_state(key,value) VALUES('custom_field_templates',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",(json.dumps(templates,ensure_ascii=False),))
        db.execute("INSERT INTO app_state(key,value) VALUES('initialized','true') ON CONFLICT(key) DO UPDATE SET value=excluded.value")
        db.execute("INSERT INTO app_state(key,value) VALUES('next_sequence',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",(str(nextseq),))
        db.commit()
    return {'saved':True,'refs_count':len(refs),'groups_count':len(groups),'nextSequence':nextseq}



# v0.15.9: controlled, atomic consolidation of TWO existing records.
# Historical full records are retained in merge_audit, even after the losing ID is removed.
def merge_existing_references(request):
    target_id=request.get('target_id'); source_id=request.get('source_id')
    picks=request.get('choices',{})
    if not all(isinstance(x,str) and validate_refid(x) for x in (target_id,source_id)) or target_id==source_id:
        raise ValueError('Zwei verschiedene gültige Referenzen auswählen')
    if not isinstance(picks,dict) or len(picks)>100 or any(not isinstance(k,str) or v not in ('target','source') for k,v in picks.items()):
        raise ValueError('Ungültige Feldauswahl')
    if request.get('confirmation')!='ZUSAMMENFUEHREN':
        raise ValueError('Ausdrückliche Bestätigung fehlt')
    with PDF_LOCK, SQLITE_LOCK, storage_connect() as db:
        db.execute("""CREATE TABLE IF NOT EXISTS merge_audit (
          id TEXT PRIMARY KEY, merged_at TEXT NOT NULL, target_id TEXT NOT NULL,
          source_id TEXT NOT NULL, target_before TEXT NOT NULL, source_before TEXT NOT NULL,
          choices_json TEXT NOT NULL, attachment_ids_json TEXT NOT NULL
        )""")
        rows=db.execute('SELECT id,data_json FROM references_library WHERE id IN (?,?)',(target_id,source_id)).fetchall()
        original={rid:json.loads(payload) for rid,payload in rows}
        if len(original)!=2:raise ValueError('Eine Referenz ist nicht mehr vorhanden; bitte neu laden')
        target=original[target_id];source=original[source_id]
        # Optimistic concurrency check prevents silent overwrite of another local window.
        if request.get('target_before')!=hashlib.sha256(json.dumps(target,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest() or request.get('source_before')!=hashlib.sha256(json.dumps(source,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest():
            raise ValueError('Referenzen wurden seit der Vorschau verändert; bitte neu laden')
        preserve={'id','sequence','group','tags','notes','pdf','shared','customFields','customFieldTypes','metadataSources','authorsStructured','mergeHistory'}
        merged=dict(target)
        scalar_keys={k for k in set(target)|set(source) if k not in preserve and isinstance(target.get(k,''),(str,int,float,bool,type(None))) and isinstance(source.get(k,''),(str,int,float,bool,type(None)))}
        for key in scalar_keys:
            a=target.get(key);b=source.get(key)
            if (a is None or a=='') and b not in (None,''):
                merged[key]=b
            elif a not in (None,'') and b not in (None,'') and a!=b:
                if picks.get(key) not in ('target','source'):raise ValueError('Auswahl für Konfliktfeld '+key+' fehlt')
                if picks[key]=='source':merged[key]=b
        # Merge group memberships and tags without duplication.
        for key in ('group','tags','metadataSources'):
            merged[key]=list(dict.fromkeys([*(target.get(key) or []),*(source.get(key) or [])]))
        if source.get('notes') and source['notes']!=target.get('notes'):
            merged['notes']=((target.get('notes','')+'\n\n') if target.get('notes') else '')+'[Zusammengeführt aus Nr. '+str(source.get('sequence','?'))+']\n'+source['notes']
        # Keep a custom-field value paired with its type when conflicts are renamed.
        fields=dict(target.get('customFields') or {})
        types=dict(target.get('customFieldTypes') or {})
        for field,value in (source.get('customFields') or {}).items():
            source_type=(source.get('customFieldTypes') or {}).get(field)
            if field not in fields:
                fields[field]=value
                if source_type is not None:types[field]=source_type
            elif fields[field]!=value or (source_type is not None and types.get(field)!=source_type):
                unique=field+' [aus Nr. '+str(source.get('sequence','?'))+']'
                if unique in fields:raise ValueError('Konflikt bei individuellem Feld '+field)
                fields[unique]=value
                if source_type is not None:types[unique]=source_type
        merged['customFields']=fields;merged['customFieldTypes']=types
        if not target.get('authorsStructured') and source.get('authorsStructured') and merged.get('authors')==source.get('authors'):
            merged['authorsStructured']=source['authorsStructured']
        if merged.get('authors')!=target.get('authors') and merged.get('authors')!=source.get('authors'):
            merged['authorsStructured']=[]
        elif merged.get('authors')==source.get('authors') and source.get('authorsStructured'):
            merged['authorsStructured']=source['authorsStructured']
        elif merged.get('authors')==target.get('authors'):
            merged['authorsStructured']=target.get('authorsStructured',[])
        merged['id']=target_id;merged['sequence']=target['sequence']
        attachment_ids=[r[0] for r in db.execute('SELECT id FROM attachment_index WHERE ref_id=?',(source_id,))]
        merged['pdf']=bool(target.get('pdf') or source.get('pdf') or attachment_ids or db.execute('SELECT 1 FROM attachment_index WHERE ref_id=?',(target_id,)).fetchone())
        audit_id=uuid.uuid4().hex;now=datetime.now(timezone.utc).isoformat(timespec='seconds')
        db.execute('INSERT INTO merge_audit VALUES (?,?,?,?,?,?,?,?)',(audit_id,now,target_id,source_id,json.dumps(target,ensure_ascii=False),json.dumps(source,ensure_ascii=False),json.dumps(picks,ensure_ascii=False),json.dumps(attachment_ids)))
        db.execute('UPDATE attachment_index SET ref_id=? WHERE ref_id=?',(target_id,source_id))
        db.execute('UPDATE references_library SET title=?,doi=?,data_json=?,changed_at=? WHERE id=?',(str(merged.get('title') or ''),str(merged.get('doi') or ''),json.dumps(merged,ensure_ascii=False),now,target_id))
        db.execute('DELETE FROM references_library WHERE id=?',(source_id,))
        return {'merged':True,'audit_id':audit_id,'target_id':target_id,'source_id':source_id,'attachments_transferred':len(attachment_ids)}


PDF_LOCK=threading.RLock()
def load_pdf_index():
    with SQLITE_LOCK, storage_connect() as db:
        data={}
        for aid,rid,filename,original in db.execute('SELECT id,ref_id,filename,original_filename FROM attachment_index'):
            data.setdefault(rid,[]).append({'id':aid,'filename':filename,'original_filename':original})
        # One-time legacy migration; preserve existing filenames unchanged.
        marker=db.execute("SELECT value FROM app_state WHERE key='attachment_migration'").fetchone()
        if marker is None:
            try: legacy=json.loads(PDF_INDEX.read_text(encoding='utf-8'))
            except (FileNotFoundError,ValueError):legacy={}
            for rid,entries in legacy.items():
                if isinstance(entries,str):entries=[{'id':uuid.uuid5(uuid.NAMESPACE_URL,rid+':'+entries).hex,'filename':entries,'original_filename':'(v0.4 import)'}]
                if not isinstance(entries,list):continue
                for entry in entries:
                    if not isinstance(entry,dict):continue
                    aid=entry.get('id') or uuid.uuid4().hex
                    filename=entry.get('filename')
                    if not isinstance(filename,str) or '/' in filename or "\\" in filename or not filename.lower().endswith('.pdf'):continue
                    db.execute('INSERT OR IGNORE INTO attachment_index(id,ref_id,filename,original_filename,created_at) VALUES (?,?,?,?,?)',(aid,rid,filename,str(entry.get('original_filename','')),datetime.now(timezone.utc).isoformat()))
            db.execute("INSERT INTO app_state(key,value) VALUES('attachment_migration','done')")
            db.commit()
            data={}
            for aid,rid,filename,original in db.execute('SELECT id,ref_id,filename,original_filename FROM attachment_index'):
                data.setdefault(rid,[]).append({'id':aid,'filename':filename,'original_filename':original})
        return data

def save_pdf_index(index):
    with SQLITE_LOCK, storage_connect() as db:
        db.execute('DELETE FROM attachment_index')
        now=datetime.now(timezone.utc).isoformat(timespec='seconds')
        db.executemany('INSERT INTO attachment_index(id,ref_id,filename,original_filename,created_at) VALUES (?,?,?,?,?)',[
            (a['id'],rid,a['filename'],a.get('original_filename',''),now)
            for rid,items in index.items() for a in items])
        db.commit()

def get_attachment(index,refid,attachment_id):
    return next((x for x in index.get(refid,[]) if x['id']==attachment_id),None)

def validate_refid(refid):
    return bool(re.fullmatch(r'[a-zA-Z0-9-]{2,100}',refid))

def local_origin_allowed(headers):
    origin=headers.get('Origin','')
    return not origin or origin in (f'http://127.0.0.1:{PORT}', f'http://localhost:{PORT}')

def safe_author(raw):
    for a,b in [('ä','ae'),('ö','oe'),('ü','ue'),('Ä','Ae'),('Ö','Oe'),('Ü','Ue'),('ß','ss')]: raw=raw.replace(a,b)
    raw=''.join(x for x in unicodedata.normalize('NFKD',raw) if not unicodedata.combining(x))
    return re.sub('[^a-zA-Z0-9-]','',raw)[:65] or 'Unbekannt'


SMART_FIELDS = {'title','authors','year','journal','doi','abstract','keywords','type','volume','issue','pmid','language'}
SMART_OPS = {'contains','equals','not_contains','starts_with','after','before'}
def validate_smart_group(obj):
    if not isinstance(obj,dict): raise ValueError('Ungültige Smart Group')
    gid=obj.get('id'); name=obj.get('name'); definition=obj.get('definition')
    if not isinstance(gid,str) or not re.fullmatch(r'[a-zA-Z0-9-]{3,80}',gid): raise ValueError('Ungültige Smart-Group-ID')
    if not isinstance(name,str) or not 1 <= len(name.strip()) <= 120: raise ValueError('Ungültiger Gruppenname')
    if not isinstance(definition,dict) or definition.get('logic') not in ('AND','OR'):
        raise ValueError('Ungültige Filterverknüpfung')
    rules=definition.get('rules')
    if not isinstance(rules,list) or not 1<=len(rules)<=12: raise ValueError('1 bis 12 Filterbedingungen erforderlich')
    for rule in rules:
        if (not isinstance(rule,dict) or rule.get('field') not in SMART_FIELDS or
            rule.get('op') not in SMART_OPS or not isinstance(rule.get('value'),str) or
            not rule['value'].strip() or len(rule['value'])>300 or not isinstance(rule.get('negate',False),bool)):
            raise ValueError('Ungültige Filterbedingung')
        if rule['op'] in ('after','before') and (rule['field']!='year' or not re.fullmatch(r'\d{4}',rule['value'])):
            raise ValueError('Jahresvergleich erfordert vierstellige Jahreszahl')
    return {'id':gid,'name':name.strip(),'definition':definition}

def smart_groups_list():
    with SQLITE_LOCK, storage_connect() as db:
        return [{'id':r[0],'name':r[1],'definition':json.loads(r[2])} for r in db.execute('SELECT id,name,definition FROM smart_groups ORDER BY name COLLATE NOCASE')]

def smart_group_save(obj):
    g=validate_smart_group(obj)
    with SQLITE_LOCK, storage_connect() as db:
        row=db.execute('SELECT name FROM smart_groups WHERE name=? AND id<>?',(g['name'],g['id'])).fetchone()
        if row: raise ValueError('Gruppenname bereits vergeben')
        if db.execute('SELECT 1 FROM groups_library WHERE name=?',(g['name'],)).fetchone():raise ValueError('Name einer manuellen Gruppe bereits vergeben')
        db.execute('INSERT INTO smart_groups(id,name,definition,changed_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, definition=excluded.definition,changed_at=excluded.changed_at',
            (g['id'],g['name'],json.dumps(g['definition'],ensure_ascii=False),datetime.now(timezone.utc).isoformat()))
    return g

def smart_group_delete(gid):
    with SQLITE_LOCK, storage_connect() as db:
        for (raw,) in db.execute('SELECT definition FROM combination_groups'):
            definition=json.loads(raw)
            if any(src.get('type')=='smart' and src.get('id')==gid for src in definition.get('sources',[])):
                raise ValueError('Smart Group wird von einer Combination Group verwendet und kann nicht gelöscht werden')
        cur=db.execute('DELETE FROM smart_groups WHERE id=?',(gid,))
        return cur.rowcount>0


COMBO_OPS={'UNION','INTERSECTION','DIFFERENCE'}
def validate_combination_group(obj):
    if not isinstance(obj,dict):raise ValueError('Ungültige Combination Group')
    gid=obj.get('id');name=obj.get('name');definition=obj.get('definition')
    if not isinstance(gid,str) or not re.fullmatch(r'[a-zA-Z0-9-]{3,80}',gid):raise ValueError('Ungültige Gruppen-ID')
    if not isinstance(name,str) or not 1<=len(name.strip())<=120:raise ValueError('Ungültiger Gruppenname')
    if not isinstance(definition,dict) or definition.get('operation') not in COMBO_OPS:raise ValueError('Ungültige Mengenoperation')
    sources=definition.get('sources')
    if not isinstance(sources,list) or not 2<=len(sources)<=12:raise ValueError('2 bis 12 Quellgruppen erforderlich')
    keys=[]
    for src in sources:
        if not isinstance(src,dict) or src.get('type') not in ('manual','smart') or not isinstance(src.get('id'),str) or not src['id'] or len(src['id'])>120:raise ValueError('Ungültige Quellgruppe')
        keys.append((src['type'],src['id']))
    if len(set(keys))!=len(keys):raise ValueError('Quellgruppen dürfen nicht mehrfach verwendet werden')
    return {'id':gid,'name':name.strip(),'definition':{'operation':definition['operation'],'sources':sources}}
def combination_groups_list():
    with SQLITE_LOCK,storage_connect() as db:
        return [{'id':r[0],'name':r[1],'definition':json.loads(r[2])} for r in db.execute('SELECT id,name,definition FROM combination_groups ORDER BY name COLLATE NOCASE')]
def combination_group_save(obj):
    g=validate_combination_group(obj)
    with SQLITE_LOCK,storage_connect() as db:
        for src in g['definition']['sources']:
            if src['type']=='manual':
                exists=db.execute('SELECT 1 FROM groups_library WHERE name=?',(src['id'],)).fetchone()
            else:
                exists=db.execute('SELECT 1 FROM smart_groups WHERE id=?',(src['id'],)).fetchone()
            if not exists:raise ValueError('Quellgruppe existiert nicht mehr: '+src['id'])
        if db.execute('SELECT 1 FROM combination_groups WHERE name=? AND id<>?',(g['name'],g['id'])).fetchone():raise ValueError('Gruppenname bereits vergeben')
        if db.execute('SELECT 1 FROM groups_library WHERE name=?',(g['name'],)).fetchone() or db.execute('SELECT 1 FROM smart_groups WHERE name=?',(g['name'],)).fetchone():raise ValueError('Gruppenname bereits vergeben')
        db.execute('INSERT INTO combination_groups(id,name,definition,changed_at) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,definition=excluded.definition,changed_at=excluded.changed_at',
          (g['id'],g['name'],json.dumps(g['definition'],ensure_ascii=False),datetime.now(timezone.utc).isoformat()))
    return g
def combination_group_delete(gid):
    with SQLITE_LOCK,storage_connect() as db:
        return db.execute('DELETE FROM combination_groups WHERE id=?',(gid,)).rowcount>0

# PubMed E-Utilities: server-side requests, limited response sizes, no external proxies.
NCBI_EUTILS = 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/'
def pubmed_request(endpoint, params, max_bytes=3_000_000):
    url=NCBI_EUTILS+endpoint+'?'+urlencode(params)
    req=Request(url,headers={'User-Agent':'DIERS-RefHub/0.12.1 (PubMed research; local desktop prototype)','Accept':'application/json, application/xml'})
    with urlopen(req,timeout=17) as response:
        blob=response.read(max_bytes+1)
        if len(blob)>max_bytes: raise ValueError('PubMed-Antwort zu groß')
    return blob

def pubmed_text(element, path):
    if element is None:return ''
    node=element.find(path)
    if node is None:return ''
    return html_module.unescape(''.join(node.itertext()).strip())

def parse_pubmed_xml(payload):
    root=ET.fromstring(payload)
    result=[]
    for rec in root.findall('./PubmedArticle'):
        cite=rec.find('MedlineCitation')
        article=cite.find('Article') if cite is not None else None
        if article is None:continue
        pmid=pubmed_text(cite,'PMID')
        if not pmid or not pmid.isdigit():continue
        authors=[]
        for person in article.findall('./AuthorList/Author'):
            last=pubmed_text(person,'LastName'); first=pubmed_text(person,'ForeName') or pubmed_text(person,'Initials')
            collective=pubmed_text(person,'CollectiveName')
            if last:authors.append(last+(', '+first if first else ''))
            elif collective:authors.append(collective)
        ids={x.attrib.get('IdType','').lower():(x.text or '').strip() for x in rec.findall('./PubmedData/ArticleIdList/ArticleId')}
        year=(pubmed_text(article,'Journal/JournalIssue/PubDate/Year') or pubmed_text(article,'ArticleDate/Year'))
        if not year:
            medline_date=pubmed_text(article,'Journal/JournalIssue/PubDate/MedlineDate')
            m=re.search(r'\b(?:19|20)\d{2}\b',medline_date)
            if m:year=m.group(0)
        abstract='\n'.join(('['+node.attrib.get('Label','')+'] ' if node.attrib.get('Label') else '')+html_module.unescape(''.join(node.itertext()).strip()) for node in article.findall('./Abstract/AbstractText') if ''.join(node.itertext()).strip())
        journal=pubmed_text(article,'Journal/Title') or pubmed_text(article,'Journal/ISOAbbreviation')
        pages=pubmed_text(article,'Pagination/MedlinePgn')
        record={'pmid':pmid,'pmcid':ids.get('pmc',''),'doi':ids.get('doi',''),'title':pubmed_text(article,'ArticleTitle'),
           'authors':'; '.join(authors),'year':year,'journal':journal,'volume':pubmed_text(article,'Journal/JournalIssue/Volume'),
           'issue':pubmed_text(article,'Journal/JournalIssue/Issue'),'pages':pages,'abstract':abstract,'type':('Review' if any((x.text or '').strip().lower() in ('review','systematic review','meta-analysis') for x in article.findall('./PublicationTypeList/PublicationType')) else 'Journal Article'),
           'url':'https://pubmed.ncbi.nlm.nih.gov/'+pmid+'/'}
        if record['title']:result.append(record)
    return result

def pubmed_search(term, start=0, page_size=20):
    term=term.strip()
    if not 1 <= len(term) <= 600:raise ValueError('Suchanfrage muss zwischen 1 und 600 Zeichen enthalten')
    if not 0 <= start <= 999:raise ValueError('Startindex außerhalb des erlaubten Bereichs')
    if not 1 <= page_size <= 100:raise ValueError('Ungültige Seitengröße')
    search=json.loads(pubmed_request('esearch.fcgi',{'db':'pubmed','term':term,'retmode':'json','retmax':page_size,'retstart':start,'tool':'DIERS_RefHub'}))
    result=search.get('esearchresult',{})
    if result.get('errorlist',{}).get('phrasesnotfound'):
        pass  # PubMed may return suggestions; do not silently modify the query.
    ids=[v for v in result.get('idlist',[]) if re.fullmatch(r'\d+',str(v))]
    records=[]
    if ids:
        records=parse_pubmed_xml(pubmed_request('efetch.fcgi',{'db':'pubmed','id':','.join(ids),'retmode':'xml','rettype':'abstract','tool':'DIERS_RefHub'},max_bytes=5_000_000))
        byid={x['pmid']:x for x in records};records=[byid[i] for i in ids if i in byid]
    return {'total':int(result.get('count',0)),'retstart':start,'results':records,'source':'PubMed'}

# Europe PMC: REST search, core metadata, cursor-independent bounded offset paging.
EUROPE_PMC_SEARCH='https://www.ebi.ac.uk/europepmc/webservices/rest/search'
def europepmc_request(params,max_bytes=8_000_000):
    """Retry transient upstream failures. Never retry invalid requests indefinitely."""
    req=Request(EUROPE_PMC_SEARCH+'?'+urlencode(params),headers={'User-Agent':'DIERS-RefHub/0.12.1 (Europe PMC research)','Accept':'application/json'})
    for attempt in range(3):
        try:
            with urlopen(req,timeout=23) as response:
                data=response.read(max_bytes+1)
            if len(data)>max_bytes:raise ValueError('Europe-PMC-Antwort zu groß')
            # Europe PMC sometimes serves HTTP 200 with incomplete/non-JSON content.
            payload=json.loads(data)
            if not isinstance(payload,dict) or not isinstance(payload.get('resultList'),dict) or not isinstance(payload['resultList'].get('result'),list) or 'hitCount' not in payload:
                raise ValueError('Europe PMC lieferte eine unvollständige Antwort')
            return data
        except HTTPError as err:
            if err.code not in (429,500,502,503,504) or attempt==2:raise
        except (URLError,TimeoutError,OSError,json.JSONDecodeError) as err:
            if attempt==2:raise
        except ValueError as err:
            if 'unvollständige Antwort' not in str(err) or attempt==2:raise
        time.sleep(1.0 * (attempt+1))
    raise RuntimeError('Europe PMC konnte nicht abgerufen werden')

def europepmc_normalize(entry):
    journal_info=entry.get('journalInfo') or {}
    journal=journal_info.get('journal') or {}
    author_list=(entry.get('authorList') or {}).get('author') or []
    author_names=[]
    for author in author_list:
        name=author.get('fullName') or ', '.join(x for x in [author.get('lastName',''),author.get('firstName','')] if x)
        if name:author_names.append(name)
    abstract=entry.get('abstractText') or ''
    if abstract:abstract=html_module.unescape(re.sub(r'<[^>]*>',' ',abstract));abstract=' '.join(abstract.split())
    publication_types=(entry.get('pubTypeList') or {}).get('pubType') or []
    type_label='Review' if any('review' in str(t).lower() or 'meta-analysis' in str(t).lower() for t in publication_types) else 'Journal Article'
    pmid=str(entry.get('pmid') or '')
    pmcid=str(entry.get('pmcid') or '')
    source=str(entry.get('source') or 'MED')
    source_id=str(entry.get('id') or pmid or pmcid)
    return {'id':source+':'+source_id,'source':source,'sourceId':source_id,'pmid':pmid,'pmcid':pmcid,'doi':entry.get('doi') or '',
        'title':html_module.unescape(entry.get('title') or ''),'authors':'; '.join(author_names) or entry.get('authorString') or '',
        'year':entry.get('pubYear') or '', 'journal':entry.get('journalTitle') or journal.get('title') or '',
        'volume':journal_info.get('volume') or entry.get('volume') or '',
        'issue':journal_info.get('issue') or entry.get('issue') or '', 'pages':entry.get('pageInfo') or '',
        'abstract':abstract,'type':type_label,'keywords':(entry.get('keywordList') or {}).get('keyword') or [],
        'url':('https://europepmc.org/article/'+quote(source,safe='')+'/'+quote(source_id,safe=''))}

def europepmc_search(term,start=0,page_size=100,cursor_mark=None):
    if not term or len(term)>600:raise ValueError('Suchanfrage muss 1–600 Zeichen enthalten')
    if start<0 or start>999 or page_size<1 or page_size>100:raise ValueError('Ungültiger Trefferbereich')
    if start%page_size:raise ValueError('Ungültiger Seitenstart')
    if cursor_mark is not None and (len(cursor_mark)>500 or not re.fullmatch(r'[A-Za-z0-9_+/*=\-]+',cursor_mark)):
        raise ValueError('Ungültiger Cursor')
    params={'query':term,'format':'json','resultType':'core','pageSize':page_size}
    if cursor_mark is not None:params['cursorMark']=cursor_mark
    else:params['page']=start//page_size+1
    payload=json.loads(europepmc_request(params))
    if not isinstance(payload,dict) or not isinstance((payload.get('resultList') or {}).get('result'),list):
        raise ValueError('Europe PMC lieferte eine unvollständige Antwort')
    records=[europepmc_normalize(entry) for entry in payload['resultList']['result']]
    total=int(payload.get('hitCount',0))
    if start<total and not records:raise ValueError('Europe PMC lieferte einen leeren Ergebnisblock')
    return {'total':total,'retstart':start,'results':records,'source':'Europe PMC','nextCursorMark':payload.get('nextCursorMark')}


# OpenAlex works search: basic page pagination (up to 1,000 results), no API key required.
# No personal user account or credentials are sent to any third-party service.
OPENALEX_SEARCH='https://api.openalex.org/works'
def openalex_abstract(inverted):
    if not isinstance(inverted,dict):return ''
    words={}
    for term,positions in inverted.items():
        if not isinstance(term,str) or not isinstance(positions,list):continue
        for pos in positions:
            if type(pos) is int and 0 <= pos <= 30000:words[pos]=term
    if not words:return ''
    return ' '.join(words[i] for i in sorted(words))[:30000]

def openalex_normalize(work):
    if not isinstance(work,dict):raise ValueError('Ungültiger OpenAlex-Datensatz')
    ids=work.get('ids') if isinstance(work.get('ids'),dict) else {}
    primary=work.get('primary_location') if isinstance(work.get('primary_location'),dict) else {}
    source=primary.get('source') if isinstance(primary.get('source'),dict) else {}
    authorships=work.get('authorships') if isinstance(work.get('authorships'),list) else []
    authors=[a['author']['display_name'] for a in authorships if isinstance(a,dict) and isinstance(a.get('author'),dict) and a['author'].get('display_name')]
    doi=work.get('doi') or ids.get('doi') or ''
    if isinstance(doi,str):doi=re.sub(r'^https?://(?:dx\.)?doi\.org/','',doi,flags=re.I)
    raw_pmid=ids.get('pmid') or ''
    raw_pmcid=ids.get('pmcid') or ''
    pmid=re.sub(r'^https?://pubmed\.ncbi\.nlm\.nih\.gov/','',str(raw_pmid),flags=re.I).strip('/')
    pmcid=re.sub(r'^https?://www\.ncbi\.nlm\.nih\.gov/pmc/articles/','',str(raw_pmcid),flags=re.I).strip('/')
    oid=str(work.get('id') or '')
    oid=oid.rsplit('/',1)[-1]
    if not re.fullmatch(r'W\d+',oid):raise ValueError('OpenAlex-Werk ohne gültige Kennung')
    loc=work.get('best_oa_location') or primary
    if not isinstance(loc,dict):loc={}
    typ=(work.get('type') or '').lower()
    if typ=='review':type_label='Review'
    elif typ=='preprint':type_label='Preprint'
    elif typ=='book':type_label='Book'
    elif typ=='book-chapter':type_label='Book Section'
    else:type_label='Journal Article'
    return {'id':'OA:'+oid,'source':'OpenAlex','sourceId':oid,'openalexId':oid,
        'doi':doi,'pmid':pmid,'pmcid':pmcid,'title':work.get('display_name') or work.get('title') or '',
        'authors':'; '.join(authors),'year':work.get('publication_year') or '',
        'journal':source.get('display_name') or '', 'volume':(work.get('biblio') or {}).get('volume') or '',
        'issue':(work.get('biblio') or {}).get('issue') or '',
        'pages':str((work.get('biblio') or {}).get('first_page') or '')+(('-'+str((work.get('biblio') or {}).get('last_page'))) if (work.get('biblio') or {}).get('last_page') else ''),
        'abstract':openalex_abstract(work.get('abstract_inverted_index')),'type':type_label,
        'keywords':[kw.get('display_name','') for kw in (work.get('keywords') or []) if isinstance(kw,dict) and kw.get('display_name')],
        'url':'https://openalex.org/'+oid}

def openalex_search(term,start=0,page_size=100):
    term=term.strip()
    if not 1<=len(term)<=600:raise ValueError('Suchanfrage muss 1–600 Zeichen enthalten')
    if not 0<=start<=999 or not 1<=page_size<=100 or start%page_size:raise ValueError('Ungültiger Trefferbereich')
    params={'search':term,'per_page':page_size,'page':start//page_size+1}
    headers={'User-Agent':'DIERS-RefHub/0.12.1 (OpenAlex research)','Accept':'application/json'}
    api_key=os.environ.get('OPENALEX_API_KEY','').strip()
    if api_key:headers['Authorization']='Bearer '+api_key
    req=Request(OPENALEX_SEARCH+'?'+urlencode(params),headers=headers)
    for attempt in range(3):
        try:
            with urlopen(req,timeout=25) as response:raw=response.read(8_000_001)
            if len(raw)>8_000_000:raise ValueError('OpenAlex-Antwort zu groß')
            data=json.loads(raw)
            if not isinstance(data,dict) or not isinstance(data.get('results'),list) or not isinstance(data.get('meta'),dict) or 'count' not in data['meta']:
                raise ValueError('OpenAlex lieferte eine unvollständige Antwort')
            total=int(data['meta']['count']);records=[openalex_normalize(x) for x in data['results']]
            if start<total and not records:raise ValueError('OpenAlex lieferte einen leeren Ergebnisblock')
            return {'total':total,'retstart':start,'results':records,'source':'OpenAlex'}
        except HTTPError as e:
            if e.code not in (429,500,502,503,504) or attempt==2:raise
        except (URLError,TimeoutError,OSError,json.JSONDecodeError) as e:
            if attempt==2:raise
        time.sleep(attempt+1)
    raise RuntimeError('OpenAlex konnte nicht abgerufen werden')

# Full Text Finder v0.12.6. Searches published metadata and bounded publisher HTML.
# A location URL is a *lead*, not proof of freely available PDF content.
def ft_safe_url(value):
    if not isinstance(value,str) or len(value)>1800:return ''
    try:
        p=urlsplit(value)
        if p.scheme!='https' or not p.hostname or p.username or p.password:return ''
        if p.port not in (None,443):return ''
        if p.hostname.lower() in ('localhost',) or p.hostname.lower().endswith(('.local','.internal')):return ''
        return value
    except ValueError:return ''

def ft_public_host(value):
    # Reject local, private and reserved destination addresses.
    value=ft_safe_url(value)
    if not value:return False
    host=urlsplit(value).hostname
    try:
        ips=socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)
        return bool(ips) and all(ipaddress.ip_address(i[4][0]).is_global for i in ips)
    except (OSError,ValueError):return False

class FTNoRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):return None

class FTMeta(HTMLParser):
    """Read DOI/PDF metadata and visible journal download links from one article page."""
    def __init__(self):
        super().__init__();self.pdf=[];self.doi=[];self.canonical=[];self.anchors=[];self._a=None
    def handle_starttag(self,tag,attrs):
        d=dict(attrs)
        if tag=='meta':
            name=str(d.get('name') or d.get('property') or '').lower()
            val=str(d.get('content') or '')
            if name in ('citation_pdf_url','dc.identifier.pdf','eprints.document_url') and val:self.pdf.append(val)
            if name in ('citation_doi','dc.identifier') and '10.' in val:self.doi.append(val)
        if tag=='link' and 'canonical' in str(d.get('rel') or '').lower():self.canonical.append(str(d.get('href') or ''))
        if tag=='a':
            self._a={'href':str(d.get('href') or ''),'title':str(d.get('title') or ''),'text':''}
        elif tag=='img' and self._a:
            self._a['text']+=' '+str(d.get('alt') or '')
    def handle_data(self,data):
        if self._a:self._a['text']+=data
    def handle_endtag(self,tag):
        if tag=='a' and self._a:
            self.anchors.append(self._a);self._a=None

def ft_page_pdf_links(page_url,doi):
    # Inspect a DOI-derived publisher ARTICLE page only. No crawling or PDF downloads.
    page_url=ft_safe_url(page_url)
    if not page_url or not ft_public_host(page_url):return []
    opener=build_opener(FTNoRedirect())
    url=page_url
    for _ in range(4):
        try:
            with opener.open(Request(url,headers={'User-Agent':'DIERS-RefHub/0.12.6 (publisher article metadata)','Accept':'text/html'}),timeout=8) as response:
                content_type=response.headers.get('Content-Type','').lower()
                if 'html' not in content_type:return []
                raw=response.read(250_001)
                if len(raw)>250_000:return []
                parser=FTMeta();parser.feed(raw.decode('utf-8','replace'))
                declared=[d.lower().strip().replace('https://doi.org/','') for d in parser.doi]
                verified=doi.lower() in declared
                links=[];seen=set()
                def add_link(value):
                    candidate=ft_safe_url(urljoin(url,value))
                    # A journal may serve PDF files from a separate, public download CDN.
                    # We only record the explicit link on the inspected article page, never crawl it.
                    # Publishers commonly host PDF files on an explicit separate CDN.
                    # Collect HTTPS URLs only; actual retrieval independently validates
                    # public DNS/IP and redirections with ft_public_host.
                    if candidate and candidate not in seen:
                        seen.add(candidate);links.append((candidate,verified))
                for pdf in parser.pdf:add_link(pdf)
                for a in parser.anchors:
                    href=a.get('href','').strip()
                    if not href:continue
                    path=urlsplit(urljoin(url,href)).path.lower()
                    label=(a.get('text','')+' '+a.get('title','')).lower()
                    # OJS galley URLs often lack .pdf extensions (e.g. /article/view/6939/5605).
                    galley=bool(re.search(r'/article/view/\d+/\d+/?$',path) or '/article/download/' in path or '/galley/' in path)
                    # Many journal PDF endpoints have no extension, e.g. /pdf-91015-35590.
                    pdf_route=bool(re.search(r'(?:^|/)(?:pdf[-_/]|download(?:s)?/pdf|fulltext/pdf)',path))
                    # PMC bin/*f1.pdf etc. are frequently individual figures, not the article.
                    if re.search(r'/bin/[^/]+\.f\d+\.pdf$',path):continue
                    pdf_label=bool(re.search(r'\b(pdf|download|full.text|volltext|pobierz|t\u00e9l\u00e9charger)\b',label))
                    if ('.pdf' in path or galley or pdf_route) and (pdf_label or path.endswith('.pdf') or galley or pdf_route):
                        add_link(href)
                    if len(links)>=12:break
                return links
        except HTTPError as exc:
            if exc.code not in (301,302,303,307,308):return []
            target=urljoin(url,exc.headers.get('Location',''))
            if not ft_public_host(target):return []
            url=target
        except (URLError,OSError,TimeoutError,ValueError):return []
    return []

FT_DOWNLOAD_LOCK=threading.RLock()
FT_DOWNLOAD_TOKENS={}
FT_PREVIEW_CACHE={}  # preview_id -> checked PDF bytes, reference and fundstelle, temporary only

def fulltext_discover(doi):
    doi=doi.strip().removeprefix('https://doi.org/').removeprefix('http://doi.org/').removeprefix('doi:')
    if not re.fullmatch(r'10\.\d{4,9}/[^\s<>]{1,250}',doi,re.I):
        raise ValueError('Eine gültige DOI ist für die Volltextsuche erforderlich')
    candidates=[];seen=set();warnings=[];publishers=[];found_openalex=False
    def add(kind,url,source,version='',license='',verified=False):
        clean=ft_safe_url(url)
        if not clean or clean in seen:return
        seen.add(clean)
        candidates.append({'kind':kind,'url':clean,'source':str(source or '')[:160],
                           'version':str(version or 'unbekannt')[:100], 'license':str(license or '')[:160],
                           'verified':bool(verified)})
    try:
        url='https://api.openalex.org/works/https://doi.org/'+quote(doi,safe='')
        with urlopen(Request(url,headers={'Accept':'application/json','User-Agent':'DIERS-RefHub/0.12.6 (fulltext lookup)'}),timeout=18) as response: raw=response.read(4_000_001)
        if len(raw)>4_000_000:raise ValueError('OpenAlex-Antwort zu groß')
        work=json.loads(raw)
        if not isinstance(work,dict) or not isinstance(work.get('locations',[]),list):raise ValueError('Ungültige OpenAlex-Antwort')
        found_openalex=True
        for loc in [work.get('best_oa_location')]+work.get('locations',[]):
            if not isinstance(loc,dict) or loc.get('is_oa') is not True:continue
            label=(loc.get('source') or {}).get('display_name') or 'OpenAlex'
            add('pdf',loc.get('pdf_url'),label,loc.get('version'),loc.get('license'))
            add('landing',loc.get('landing_page_url'),label,loc.get('version'),loc.get('license'))
            if loc.get('landing_page_url'):publishers.append(loc['landing_page_url'])
    except (HTTPError,URLError,TimeoutError,OSError,ValueError,json.JSONDecodeError) as exc:
        warnings.append('OpenAlex: '+str(exc)[:180])
    try:
        url='https://api.crossref.org/works/'+quote(doi,safe='')
        with urlopen(Request(url,headers={'Accept':'application/json','User-Agent':'DIERS-RefHub/0.12.6 (fulltext lookup)'}),timeout=15) as response:raw=response.read(3_000_001)
        if len(raw)>3_000_000:raise ValueError('Crossref-Antwort zu groß')
        obj=json.loads(raw);message=obj.get('message',{}) if isinstance(obj,dict) else {}
        if isinstance(message,dict):
            publisher_url=message.get('URL')
            if ft_safe_url(publisher_url):publishers.append(publisher_url)
            for item in message.get('link',[]) or []:
                if not isinstance(item,dict):continue
                link=item.get('URL');type_text=str(item.get('content-type','')).lower()
                kind='pdf' if 'pdf' in type_text or str(link or '').lower().split('?')[0].endswith('.pdf') else 'landing'
                add(kind,link,'Crossref / Verlag',license='Zugriff nicht geprüft')
    except (HTTPError,URLError,TimeoutError,OSError,ValueError,json.JSONDecodeError) as exc:
        warnings.append('Crossref: '+str(exc)[:180])
    # Follow the DOI resolver as a final article-page source even when OpenAlex
    # / Crossref lack useful landing URLs. The page is inspected only once:
    # no recursive crawler, no unrestricted search or automated download.
    publishers.append('https://doi.org/'+doi)
    for publisher in list(dict.fromkeys(publishers))[:6]:
        if len(candidates)>=55:break
        for link,doi_verified in ft_page_pdf_links(publisher,doi):
            add('pdf',link,'Verlagsseite (PDF-Downloadlink)'+(' · DOI bestätigt' if doi_verified else ''),verified=False)
    add('landing','https://doi.org/'+doi,'DOI / Verlagsseite')
    with FT_DOWNLOAD_LOCK:
        now=time.monotonic()
        for k,v in list(FT_DOWNLOAD_TOKENS.items()):
            if now-v['created']>1800: FT_DOWNLOAD_TOKENS.pop(k,None)
        for c in candidates:
            if c['kind']=='pdf':
                token=uuid.uuid4().hex
                c['download_token']=token
                FT_DOWNLOAD_TOKENS[token]={'url':c['url'],'doi':doi.lower(),'created':now}
    return {'doi':doi,'open_access':found_openalex and any(c['source'] not in ('Crossref / Verlag','DOI / Verlagsseite') for c in candidates),
            'candidates':candidates[:60], 'provider':'OpenAlex + Crossref + Verlagsmetadaten', 'warnings':warnings}


# Local, opt-in acquisition of a discovered PDF. No credentials/cookies or paywall bypass.
def ft_validate_pdf_reply(payload, content_type='', declared_length=None):
    """Inspect a fetched PDF, distinguish HTML/challenge pages from corrupt files.

    Some legitimate PDFs have long trailing padding after %%EOF. Do not treat a
    link, Content-Type header or file extension as proof of a complete PDF.
    """
    if not payload.startswith(b'%PDF-'):
        snippet=payload[:4096].lstrip().lower()
        content_type=str(content_type or '').lower()
        if ('html' in content_type or snippet.startswith((b'<!doctype html',b'<html'))
                or b'<html' in snippet[:500]):
            raise ValueError('Die Fundstelle liefert statt einer PDF eine HTML-Seite (z. B. Anmeldung, Weiterleitung oder Zugriffssperre). Bitte Link im Browser öffnen und die PDF bei Verfügbarkeit manuell anhängen.')
        raise ValueError('Die Fundstelle liefert keine PDF-Datei (Antwort beginnt nicht mit %PDF-).')
    if declared_length is not None and len(payload)!=declared_length:
        raise ValueError('PDF-Abruf unvollständig: '+str(len(payload))+' von '+str(declared_length)+' Bytes empfangen.')
    # Some publishers append long harmless padding after the last PDF marker.
    if b'%%EOF' not in payload[-65536:]:
        raise ValueError('Die PDF-Antwort enthält keine gültige Endmarkierung (%%EOF) in den letzten 64 KB; möglicherweise unvollständig.')
    return payload


def ft_https_context():
    # TLS verification is mandatory. Windows roots are considered by Python's
    # default SSL context; corporate proxy roots can also be supplied as a PEM.
    context=ssl.create_default_context()
    pem=os.environ.get('REFHUB_CA_BUNDLE','').strip()
    if pem:
        path=Path(pem).expanduser()
        if not path.is_file():
            raise ValueError('REFHUB_CA_BUNDLE verweist auf keine vorhandene PEM-Zertifikatsdatei.')
        try:context.load_verify_locations(cafile=str(path))
        except (ssl.SSLError,OSError) as exc:
            raise ValueError('Die zusätzliche PEM-Zertifikatsdatei kann nicht geladen werden: '+str(exc)[:160]) from exc
    return context

def ft_fetch_pdf(url, max_bytes=30*1024*1024):
    if not ft_public_host(url):raise ValueError('Unsichere oder nicht öffentliche PDF-Adresse')
    from urllib.request import HTTPSHandler
    opener=build_opener(FTNoRedirect(),HTTPSHandler(context=ft_https_context()))
    current=url
    for _ in range(5):
        if not ft_public_host(current):raise ValueError('PDF-Weiterleitung auf unzulässige Adresse')
        try:
            with opener.open(Request(current,headers={'User-Agent':'DIERS-RefHub/0.14.0 (user initiated PDF fetch)','Accept':'application/pdf,application/octet-stream;q=0.9'}),timeout=20) as response:
                if response.status!=200:raise ValueError('PDF-Abruf: HTTP '+str(response.status))
                declared=response.headers.get('Content-Length')
                if declared:
                    try:declared=int(declared)
                    except (ValueError,TypeError):declared=None
                if declared is not None and declared>max_bytes:raise ValueError('PDF überschreitet 30 MB')
                payload=response.read(max_bytes+1)
                if len(payload)>max_bytes:raise ValueError('PDF überschreitet 30 MB')
                return ft_validate_pdf_reply(payload,response.headers.get('Content-Type',''),declared)
        except HTTPError as exc:
            if exc.code in (301,302,303,307,308):
                new=exc.headers.get('Location','')
                if not new:raise ValueError('PDF-Weiterleitung ohne Ziel')
                current=urljoin(current,new)
                continue
            raise ValueError('PDF-Abruf HTTP '+str(exc.code)) from exc
        except (URLError,TimeoutError,OSError) as exc:
            detail=str(exc)
            if ('CERTIFICATE_VERIFY_FAILED' in detail or 'certificate verify failed' in detail.lower()):
                raise ValueError('TLS-Zertifikat konnte nicht verifiziert werden. Bitte Windows-/Unternehmenszertifikate prüfen oder eine vertrauenswürdige PEM-Datei über REFHUB_CA_BUNDLE hinterlegen. Zertifikatsprüfung bleibt aktiv.') from exc
            raise ValueError('PDF-Abruf fehlgeschlagen: '+detail[:160]) from exc
    raise ValueError('Zu viele PDF-Weiterleitungen')

def ft_check_download_reference(refid,token):
    """A discovered URL is usable only for the unchanged DOI of its library reference."""
    if not validate_refid(refid) or not isinstance(token,str) or not re.fullmatch(r'[a-f0-9]{32}',token):
        raise ValueError('Ungültige PDF-Anfrage')
    with FT_DOWNLOAD_LOCK:
        entry=FT_DOWNLOAD_TOKENS.get(token)
        if not entry or time.monotonic()-entry['created']>1800:
            raise ValueError('Fundstelle abgelaufen. Bitte Volltextsuche erneut starten.')
        url=entry['url'];doi=entry['doi']
    with SQLITE_LOCK, storage_connect() as db:
        row=db.execute('SELECT sequence,doi,data_json FROM references_library WHERE id=?',(refid,)).fetchone()
    if not row:raise ValueError('Referenz nicht gefunden')
    if str(row[1] or '').strip().lower().removeprefix('https://doi.org/')!=doi:
        raise ValueError('DOI der Referenz wurde inzwischen geändert. Bitte Suche wiederholen.')
    return url,doi,row

def ft_identity_normalize(value):
    # Strip formatting differences while preserving word order for a conservative match.
    value=unicodedata.normalize('NFKD',str(value or ''))
    value=''.join(ch for ch in value if not unicodedata.combining(ch))
    return ' '.join(re.findall(r'[a-z0-9]+',value.casefold()))

def ft_identity_check(payload, reference, expected_doi):
    """Advisory, local PDF text comparison; never modifies the library or blocks user choice."""
    title=str(reference.get('title') or '')
    authors=str(reference.get('authors') or '')
    year=str(reference.get('year') or '')
    result={'status':'unverified','headline':'Identität nicht sicher prüfbar','details':[],
            'extracted_pages':0,'matched':[], 'warnings':[]}
    try:
        reader=PdfReader(BytesIO(payload),strict=False)
        if reader.is_encrypted:
            result['warnings'].append('Verschlüsselte PDF: Text konnte nicht ausgelesen werden.')
            return result
        texts=[]
        for page_num in range(min(len(reader.pages),3)):
            page=reader.pages[page_num]
            try: text=page.extract_text() or ''
            except Exception: text=''
            texts.append(text[:25000]);result['extracted_pages']+=1
        first=texts[0] if texts else ''
        full='\n'.join(texts)[:50000]
    except Exception:
        result['warnings'].append('PDF-Textextraktion fehlgeschlagen. Bitte visuell prüfen.')
        return result
    if len(ft_identity_normalize(full))<90:
        result['warnings'].append('Zu wenig auslesbarer Text (möglicherweise Scan). Bitte visuell prüfen.')
        return result
    # DOI detection must be on the first page: a cited DOI in the references section is not an identity match.
    doi_pattern=r'10\.\d{4,9}/[a-z0-9][a-z0-9._;()/:-]*'
    first_dois={m.group(0).rstrip('.,;:)').lower() for m in re.finditer(doi_pattern,first,re.I)}
    doi=str(expected_doi or '').lower().strip().removeprefix('https://doi.org/')
    doi_match=doi in first_dois
    if doi_match:
        result['matched'].append('DOI')
        result['details'].append('Die DOI der Referenz wurde auf der ersten PDF-Seite gefunden.')
    elif first_dois:
        result['warnings'].append('Auf Seite 1 steht eine andere DOI: '+', '.join(sorted(first_dois)[:3]))
    else:
        result['details'].append('Auf der ersten PDF-Seite wurde keine auslesbare DOI gefunden.')
    normal_pdf=ft_identity_normalize(full[:30000]);normal_title=ft_identity_normalize(title)
    title_match=False
    if len(normal_title)>=20:
        if normal_title in normal_pdf:
            title_match=True
        else:
            # Titles may be interrupted by PDF line numbers/headers. Compare a sliding text window.
            words=normal_pdf.split(); count=len(normal_title.split())
            title_match=any(SequenceMatcher(None,normal_title,' '.join(words[i:i+count+3])).ratio()>=.88
                            for i in range(min(max(0,len(words)-count+1),170)))
    if title_match:
        result['matched'].append('Titel')
        result['details'].append('Publikationstitel stimmt mit auslesbarem PDF-Text überein.')
    else:
        result['warnings'].append('Der vollständige Publikationstitel wurde in den ersten drei Seiten nicht sicher erkannt.')
    # Authors are only supporting evidence; absence does not mean wrong publication.
    first_author=authors.split(';')[0].strip()
    surname=first_author.split(',')[0].strip() if ',' in first_author else first_author.split()[-1] if first_author else ''
    surname_norm=ft_identity_normalize(surname)
    author_match=len(surname_norm)>=4 and re.search(r'\b'+re.escape(surname_norm)+r'\b',normal_pdf[:8000]) is not None
    if author_match:
        result['matched'].append('Erstautor')
        result['details'].append('Erstautor wurde im PDF-Text erkannt.')
    else:
        result['details'].append('Erstautor im auslesbaren Text nicht bestätigt.')
    if re.fullmatch(r'\d{4}',year) and re.search(r'\b'+re.escape(year)+r'\b',normal_pdf[:6000]):
        result['matched'].append('Jahr')
    # Multiple DOIs on page 1 are possible (e.g. corrections, citations). Do not automatically reject.
    if doi_match and (title_match or author_match):
        result['status']='match';result['headline']='Hohe bibliografische Übereinstimmung'
    elif doi_match:
        result['status']='review';result['headline']='DOI stimmt überein – weitere Angaben prüfen'
    elif first_dois and not title_match and not author_match:
        result['status']='warning';result['headline']='Möglicherweise eine andere Publikation'
    elif title_match and author_match:
        result['status']='match';result['headline']='Hohe Titel- und Autorenübereinstimmung'
    elif title_match or author_match:
        result['status']='review';result['headline']='Teilweise Übereinstimmung – bitte prüfen'
    else:
        result['status']='unverified';result['headline']='Identität nicht sicher prüfbar'
    return result

def ft_preview_prepare(refid,token):
    """Fetch once for user review; do not create an attachment or write to the PDF archive."""
    url,doi,row=ft_check_download_reference(refid,token)
    ref=json.loads(row[2])
    with SQLITE_LOCK, storage_connect() as db:
        title_row=db.execute('SELECT title FROM references_library WHERE id=?',(refid,)).fetchone()
    ref['title']=title_row[0] if title_row else ref.get('title','')
    with FT_DOWNLOAD_LOCK:
        now=time.monotonic()
        for key,entry in list(FT_PREVIEW_CACHE.items()):
            if now-entry['created']>600:FT_PREVIEW_CACHE.pop(key,None)
        for key,entry in FT_PREVIEW_CACHE.items():
            if entry['ref_id']==refid and entry['token']==token:
                return {'preview_id':key,'size':len(entry['payload']),'identity':entry['identity']}
    payload=ft_fetch_pdf(url)
    identity=ft_identity_check(payload,ref,doi)
    with FT_DOWNLOAD_LOCK:
        now=time.monotonic()
        # Bounded in-memory cache: at most three PDFs, each individually <=30 MB.
        while len(FT_PREVIEW_CACHE)>=3:
            oldest=min(FT_PREVIEW_CACHE,key=lambda k:FT_PREVIEW_CACHE[k]['created'])
            FT_PREVIEW_CACHE.pop(oldest,None)
        preview_id=uuid.uuid4().hex
        FT_PREVIEW_CACHE[preview_id]={'ref_id':refid,'token':token,'doi':doi,'created':now,'payload':payload,'identity':identity}
    return {'preview_id':preview_id,'size':len(payload),'identity':identity}

def ft_preview_content(preview_id):
    if not isinstance(preview_id,str) or not re.fullmatch(r'[a-f0-9]{32}',preview_id):
        raise ValueError('Ungültige Vorschau-ID')
    with FT_DOWNLOAD_LOCK:
        entry=FT_PREVIEW_CACHE.get(preview_id)
        if not entry or time.monotonic()-entry['created']>600:
            FT_PREVIEW_CACHE.pop(preview_id,None)
            raise ValueError('PDF-Vorschau abgelaufen. Bitte erneut öffnen.')
        return entry['payload']

def ft_save_download(refid, token, preview_id=None):
    url,doi,row=ft_check_download_reference(refid,token)
    sequence,actual_doi,raw=row
    payload=None
    if preview_id:
        if not isinstance(preview_id,str) or not re.fullmatch(r'[a-f0-9]{32}',preview_id):
            raise ValueError('Ungültige Vorschau-ID')
        with FT_DOWNLOAD_LOCK:
            entry=FT_PREVIEW_CACHE.get(preview_id)
            if not entry or time.monotonic()-entry['created']>600:
                raise ValueError('Vorschau abgelaufen. Bitte erneut öffnen.')
            if entry['ref_id']!=refid or entry['token']!=token or entry['doi']!=doi:
                raise ValueError('PDF-Vorschau gehört nicht zur ausgewählten Referenz')
            payload=entry['payload']
    r=json.loads(raw)
    author=safe_author(str(r.get('authors','')).split(';')[0].split(',')[0])
    year=str(r.get('year') or '')
    if not re.fullmatch(r'\d{4}',year):year='oJ'
    if payload is None:payload=ft_fetch_pdf(url)
    digest=hashlib.sha256(payload).digest()
    with PDF_LOCK:
        PDF_BASE.mkdir(parents=True,exist_ok=True)
        index=load_pdf_index()
        for existing in index.get(refid,[]):
            target=PDF_BASE/existing['filename']
            if target.is_file() and target.stat().st_size==len(payload) and hashlib.sha256(target.read_bytes()).digest()==digest:
                return {'already_present':True, **existing}
        stem=f'{sequence}-{author}-{year}'
        allnames={a['filename'] for items in index.values() for a in items}
        filename=stem+'.pdf';part=2
        while filename in allnames or (PDF_BASE/filename).exists():
            filename=f'{stem}-{part}.pdf';part+=1
        attachment_id=uuid.uuid4().hex
        tmp=PDF_BASE/(attachment_id+'.download')
        try:
            tmp.write_bytes(payload)
            os.replace(tmp,PDF_BASE/filename)
            a={'id':attachment_id,'filename':filename,'original_filename':urlsplit(url).path.rsplit('/',1)[-1][:200] or 'Volltext aus Fundstelle'}
            index.setdefault(refid,[]).append(a)
            try:save_pdf_index(index)
            except Exception:
                (PDF_BASE/filename).unlink(missing_ok=True)
                raise
        finally:tmp.unlink(missing_ok=True)
    return {'already_present':False, **a}

# Conservative bibliographic identification: never infer a DOI from title-only similarity.
def enrich_identity_text(value):
    text=unicodedata.normalize('NFKD',str(value or '')).lower()
    return ' '.join(re.sub(r'[^a-z0-9]+',' ', ''.join(c for c in text if not unicodedata.combining(c))).split())

def enrich_surname(authors):
    author=str(authors or '').split(';')[0].split(' and ')[0].strip()
    if not author:return ''
    if ',' in author:return enrich_identity_text(author.split(',')[0].strip())
    return enrich_identity_text(author.split()[-1])

def enrich_title_similarity(a, b):
    """Conservative word-aware similarity; never use title similarity alone for auto-assign."""
    from difflib import SequenceMatcher
    left, right = enrich_identity_text(a), enrich_identity_text(b)
    if not left or not right: return 0.0
    if left == right: return 1.0
    char_score = SequenceMatcher(None, left, right).ratio()
    aa, bb = set(left.split()), set(right.split())
    overlap = len(aa & bb) / max(1, len(aa | bb))
    return round(max(char_score, (char_score + overlap) / 2), 4)

def enrich_candidate_status(record, target):
    score = enrich_title_similarity(record.get('title'), target.get('title'))
    if score < .82: return 'ignore'
    year = str(record.get('year') or '').strip()
    target_year = str(target.get('year') or '').strip()
    surname = enrich_surname(record.get('authors'))
    target_surname = enrich_surname(target.get('authors'))
    # Clearly wrong identities must never be suggested or auto-assigned.
    if year and target_year and year != target_year: return 'ignore'
    if surname and target_surname and surname != target_surname: return 'ignore'
    if score >= .985 and year and target_year and surname and target_surname:
        return 'strong'
    return 'review'

def enrich_get_json(url):
    req = Request(url, headers={'Accept': 'application/json', 'User-Agent': 'DIERS-RefHub-Prototype/0.12.6 (bibliographic metadata)'})
    with urlopen(req, timeout=16) as response:
        payload = response.read(2_000_001)
        if len(payload) > 2_000_000: raise ValueError('API-Antwort zu groß')
    return json.loads(payload)

def enrich_by_existing_doi(doi):
    """Resolve a known DOI directly; do not search other identities by title."""
    doi = re.sub(r'^https?://(?:dx\.)?doi\.org/', '', str(doi or '').strip(), flags=re.I)
    if not re.fullmatch(r'10\.\d{4,9}/[^\s<>]{1,250}',doi,re.I):
        raise ValueError('Ungültige DOI')
    records, errors=[] , []
    for provider in ('Crossref','OpenAlex'):
        url = ('https://api.crossref.org/works/' + quote(doi,safe='') if provider=='Crossref'
               else 'https://api.openalex.org/works/https://doi.org/' + quote(doi,safe=''))
        try:
            data=enrich_get_json(url)
            if provider=='Crossref':
                item=data.get('message') or {}
                authors='; '.join(', '.join(filter(None,[str(a.get('family') or ''),str(a.get('given') or '')])) for a in item.get('author',[]) if isinstance(a,dict))
                dated=(item.get('published') or item.get('issued') or {}).get('date-parts') or [[]]
                rec={'doi':item.get('DOI') or doi,'title':(item.get('title') or [''])[0], 'authors':authors,
                     'year':str(dated[0][0]) if dated and dated[0] else '',
                     'journal':(item.get('container-title') or [''])[0], 'volume':item.get('volume') or '',
                     'issue':item.get('issue') or '', 'pages':item.get('page') or '',
                     'articleNumber':item.get('article-number') or '',
                     'publisher':item.get('publisher') or '',
                     'bookTitle':(item.get('container-title') or [''])[0] if item.get('type') in ('book-chapter','book-part','book-section') else '',
                     'editors':'; '.join(', '.join(filter(None,[str(a.get('family') or ''),str(a.get('given') or '')])) for a in item.get('editor',[]) if isinstance(a,dict)),
                     'source':provider}
            else:
                item=data; authors='; '.join(a['author']['display_name'] for a in item.get('authorships',[]) if isinstance(a,dict) and isinstance(a.get('author'),dict) and a['author'].get('display_name'))
                bib=item.get('biblio') or {}; loc=item.get('primary_location') or {}; journal=(loc.get('source') or {}).get('display_name') or ''
                pages='-'.join(str(bib[k]) for k in ('first_page','last_page') if bib.get(k))
                rec={'doi':doi,'title':item.get('display_name') or item.get('title') or '',
                     'authors':authors,'year':str(item.get('publication_year') or ''),'journal':journal,
                     'volume':bib.get('volume') or '', 'issue':bib.get('issue') or '',
                     'pages':pages,'source':provider}
            if enrich_identity_text(rec.get('doi')).replace(' ','') != enrich_identity_text(doi).replace(' ',''):
                # A DOI-based response must not silently supply a different identifier.
                if str(rec.get('doi','')).lower()!=doi.lower(): continue
            records.append(rec)
        except (HTTPError,URLError,TimeoutError,OSError,ValueError,KeyError,TypeError,json.JSONDecodeError) as exc:
            errors.append(provider+': '+str(exc)[:120])
    return {'doi':doi,'candidates':records,'errors':errors}

def enrich_search_variants(title):
    clean = ' '.join(str(title).split())
    # Alternative searches help when an index tokenizes punctuation or subtitles differently.
    shorter = re.split(r'\s*:\s*|\s+[–—]\s+', clean, maxsplit=1)[0].strip()
    if len(shorter) < 18 or shorter == clean:
        words = clean.split()
        shorter = ' '.join(words[:min(11, len(words))])
    return [clean] + ([shorter] if shorter != clean and len(shorter) >= 18 else [])

def enrich_metadata(title, year='', authors=''):
    if not isinstance(title, str) or not 8 <= len(title.strip()) <= 500:
        raise ValueError('Titel muss 8 bis 500 Zeichen enthalten')
    if len(str(authors)) > 1000 or not re.fullmatch(r'\d{4}|', str(year)):
        raise ValueError('Ungültiges Jahr oder Autorenfeld')
    target = {'title': title, 'year': year, 'authors': authors}
    candidates, errors, providers = {}, [], []
    examined = {'Crossref': 0, 'OpenAlex': 0}
    rejected = {'title': 0, 'year': 0, 'author': 0, 'no_doi': 0}
    variants = enrich_search_variants(title)
    attempts = []
    promising_title_seen = False

    def add_candidate(rec, provider):
        nonlocal promising_title_seen
        doi = str(rec.get('doi') or '').strip()
        if not re.fullmatch(r'10\.\d{4,9}/\S+', doi, re.I):
            rejected['no_doi'] += 1
            return
        score = enrich_title_similarity(rec.get('title'), title)
        if score >= .82: promising_title_seen = True
        match = enrich_candidate_status(rec, target)
        if match == 'ignore':
            reason = 'title' if score < .82 else 'year' if (str(rec.get('year') or '').strip() and str(year) and str(rec.get('year')) != str(year)) else 'author'
            rejected[reason] += 1
            return
        result = dict(rec, source=provider, match=match, titleSimilarity=score)
        key = doi.lower()
        old = candidates.get(key)
        if not old or (old['match'] != 'strong' and match == 'strong') or (not old.get('volume') and result.get('volume')):
            candidates[key] = result

    def query_provider(provider, search_title):
        if provider == 'Crossref':
            url = 'https://api.crossref.org/works?' + urlencode({
                'query.bibliographic': search_title, 'rows': 20,
                'select': 'DOI,title,author,published,issued,container-title,volume,issue,page,article-number,abstract,publisher,type,editor'
            })
        else:
            url = 'https://api.openalex.org/works?' + urlencode({'search': search_title, 'per-page': 20})
        attempts.append({'provider': provider, 'query': search_title})
        try:
            data = enrich_get_json(url)
            if provider not in providers: providers.append(provider)
            if provider == 'Crossref':
                items = (data.get('message') or {}).get('items', [])
            else:
                items = data.get('results', [])
            if not isinstance(items, list): raise ValueError('Unerwartete Antwortstruktur')
            for item in items:
                if not isinstance(item, dict): continue
                examined[provider] += 1
                if provider == 'Crossref':
                    a = '; '.join(', '.join(filter(None, [str(x.get('family') or ''), str(x.get('given') or '')])) for x in (item.get('author') or []) if isinstance(x, dict))
                    yr = (item.get('published') or item.get('issued') or {}).get('date-parts') or [[]]
                    rec = {'doi': item.get('DOI') or '', 'title': (item.get('title') or [''])[0],
                           'authors': a, 'year': str(yr[0][0]) if yr and yr[0] else '',
                           'journal': (item.get('container-title') or [''])[0],
                           'volume': item.get('volume') or '', 'issue': item.get('issue') or '',
                           'pages': item.get('page') or '', 'articleNumber': item.get('article-number') or ''}
                else:
                    doi = str(item.get('doi') or '')
                    doi = re.sub(r'^https?://(?:dx\.)?doi\.org/', '', doi, flags=re.I)
                    auth = item.get('authorships') or []
                    a = '; '.join(x['author']['display_name'] for x in auth if isinstance(x, dict) and isinstance(x.get('author'), dict) and x['author'].get('display_name'))
                    primary = item.get('primary_location') or {}
                    source = primary.get('source') or {}
                    biblio = item.get('biblio') or {}
                    rec = {'doi': doi, 'title': item.get('display_name') or item.get('title') or '',
                           'authors': a, 'year': str(item.get('publication_year') or ''),
                           'journal': source.get('display_name') or '',
                           'volume': biblio.get('volume') or '', 'issue': biblio.get('issue') or '',
                           'pages': ('-'.join(str(biblio[k]) for k in ('first_page', 'last_page') if biblio.get(k))) }
                add_candidate(rec, provider)
        except (HTTPError, URLError, TimeoutError, OSError, ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
            errors.append(provider + ': ' + str(exc)[:120])

    for provider in ('Crossref', 'OpenAlex'):
        query_provider(provider, variants[0])
    # Only retry with a shortened title when neither provider returns a plausible
    # title (even a wrong-year one). Avoid unnecessary queries and excess traffic.
    if not promising_title_seen and len(variants) > 1:
        for provider in ('Crossref', 'OpenAlex'):
            query_provider(provider, variants[1])
    strong = [c for c in candidates.values() if c['match'] == 'strong']
    status = 'automatic' if len(strong) == 1 and len(candidates) == 1 else 'review' if candidates else 'none'
    choice = strong[0] if status == 'automatic' else None
    ordered = sorted(candidates.values(), key=lambda c: (c['match'] != 'strong', -c.get('titleSimilarity', 0)))
    diagnostic = {'examined': examined, 'excluded': rejected, 'queries': attempts}
    return {'status': status, 'candidate': choice, 'candidates': ordered[:30],
            'providers': providers, 'errors': errors, 'diagnostic': diagnostic}


# v0.14.0: DOI-independent, reference-type-aware comprehensive metadata discovery.
# Sources are suggestions, never blindly overwrite existing bibliographic values.
METADATA_FIELDS = ('doi','title','authors','year','journal','volume','issue','pages','articleNumber',
                   'publisher','bookTitle','editors','isbn','issn','edition','institution','thesisType',
                   'conferenceName','conferenceLocation','conferenceDate','publicationDate','language',
                   'url','abstract','keywords','shortTitle','journalAbbr','pmid','pmcid')

def metadata_string(x):
    if isinstance(x,list): return '; '.join(str(v) for v in x if v is not None)
    return str(x if x is not None else '')

def metadata_orcid(value):
    """Return a canonical ORCID only when its ISO 7064 Mod 11-2 check digit is valid."""
    raw=re.sub(r'^https?://(?:www\.)?orcid\.org/', '', str(value or '').strip(),flags=re.I)
    digits=re.sub(r'-','',raw).upper()
    if not re.fullmatch(r'\d{15}[\dX]',digits):return ''
    total=0
    for digit in digits[:15]:total=(total+int(digit))*2
    check=(12-total%11)%11
    if digits[-1] != ('X' if check==10 else str(check)):return ''
    return '-'.join([digits[:4],digits[4:8],digits[8:12],digits[12:]])

def metadata_crossref_people(people):
    results=[]
    for person in people or []:
        if not isinstance(person,dict):continue
        family=str(person.get('family') or '').strip();given=str(person.get('given') or '').strip()
        # Corporate authors must not be guessed into a person's family name.
        if not family or person.get('name') or not (family or given):return []
        results.append({'family':family,'given':given,'prefix':'','suffix':'',
                        'orcid':metadata_orcid(person.get('ORCID'))})
    return results

def metadata_openalex_orcid_people(people):
    """No inferred given/family from display names; provide ORCID for safe cross-source matching."""
    out=[]
    for item in people or []:
        author=item.get('author') if isinstance(item,dict) else None
        if not isinstance(author,dict):continue
        name=str(author.get('display_name') or '').strip()
        if name:out.append({'display':name,'orcid':metadata_orcid(author.get('orcid'))})
    return out

def metadata_crossref(m):
    dated=(m.get('published') or m.get('issued') or {}).get('date-parts') or [[]]
    date=dated[0] if dated else []
    names=lambda key:'; '.join(', '.join(filter(None,[a.get('family') or '',a.get('given') or ''])) for a in m.get(key,[]) if isinstance(a,dict))
    typ=m.get('type') or ''
    bookish=typ in ('book-chapter','book-section','book-part','proceedings-article')
    container=(m.get('container-title') or [''])[0]
    conf=m.get('event') or {}; conf=conf if isinstance(conf,dict) else {}
    record={
      'doi':m.get('DOI') or '', 'title':(m.get('title') or [''])[0], 'authors':names('author'),
      'editors':names('editor'),'year':str(date[0]) if date else '',
      'journal':container if typ=='journal-article' else '',
      'bookTitle':container if bookish else '', 'publisher':m.get('publisher') or '',
      'volume':m.get('volume') or '', 'issue':m.get('issue') or '', 'pages':m.get('page') or '',
      'articleNumber':m.get('article-number') or '', 'isbn':metadata_string(m.get('ISBN')),
      'issn':metadata_string(m.get('ISSN')),'edition':metadata_string(m.get('edition')),
      'language':m.get('language') or '', 'url':m.get('URL') or '', 'shortTitle':(m.get('short-title') or [''])[0], 'keywords':metadata_string(m.get('subject')), 
      'publicationDate':'-'.join(str(p) for p in date),
      'abstract':re.sub(r'<[^>]+>',' ',m.get('abstract') or '').strip(),
      'conferenceName':conf.get('name') or '', 'conferenceLocation':conf.get('location') or '',
      'conferenceDate':conf.get('start') or '',
      'source':'Crossref', 'authorsStructured':metadata_crossref_people(m.get('author')),
    }
    return record

def metadata_openalex(m):
    authors='; '.join((a.get('author') or {}).get('display_name') or '' for a in m.get('authorships',[]) if isinstance(a,dict))
    bib=m.get('biblio') or {}; loc=m.get('primary_location') or {}; source=loc.get('source') or {}
    pages='-'.join(str(bib[k]) for k in ('first_page','last_page') if bib.get(k))
    return {'doi':re.sub(r'^https?://(?:dx\.)?doi\.org/','',m.get('doi') or '',flags=re.I),
      'title':m.get('display_name') or m.get('title') or '', 'authors':authors,
      'year':str(m.get('publication_year') or ''),'journal':source.get('display_name') or '',
      'volume':bib.get('volume') or '', 'issue':bib.get('issue') or '', 'pages':pages,
      'publicationDate':m.get('publication_date') or '', 'institution':'; '.join(x.get('display_name','') for x in m.get('institutions',[]) if isinstance(x,dict)),
      'language':m.get('language') or '', 'url':loc.get('landing_page_url') or '', 'source':'OpenAlex',
      'authorOrcidMatches':metadata_openalex_orcid_people(m.get('authorships'))}

def metadata_openlibrary(m):
    # Search results are editions/works; edition and ISBN may refer to different manifestations.
    isbn=m.get('isbn') or []; editions=m.get('edition_key') or []
    return {'doi':'','title':m.get('title') or '',
      'authors':'; '.join(m.get('author_name') or []),
      'year':str(m.get('first_publish_year') or ''),
      'publisher':'; '.join((m.get('publisher') or [])[:8]),
      'isbn':isbn[0] if len(set(isbn))==1 else '',
      'edition':m.get('edition_count') and '' or '',
      'language':'; '.join((m.get('language') or [])[:8]),
      'url':'https://openlibrary.org'+str(m.get('key') or '') if str(m.get('key') or '').startswith('/') else '',
      'source':'Open Library',
      'metadataExtra':{'openLibraryEditionKeys':editions[:30], 'isbnCandidates':list(dict.fromkeys(isbn[:30])), 'availableEditions':m.get('edition_count') or 0}}

def metadata_dnb_marc(record):
    """Map a DNB MARC21 XML record to reviewable thesis/catalog metadata."""
    ns={'m':'http://www.loc.gov/MARC21/slim'}
    def subfields(tag, code=None):
        values=[]
        for field in record.findall('m:datafield',ns):
            if field.get('tag')!=tag:continue
            for sub in field.findall('m:subfield',ns):
                if code is None or sub.get('code')==code:
                    value=' '.join((sub.text or '').split()).strip(' /,:;')
                    if value:values.append(value)
        return values
    def first(tag,code):return next(iter(subfields(tag,code)),'')
    title=first('245','a');subtitle=first('245','b')
    if subtitle and subtitle.lower() not in title.lower():title=title.rstrip(' /:')+': '+subtitle
    author=first('100','a') or first('700','a')
    dates=subfields('264','c')+subfields('260','c')
    years=re.findall(r'(?<!\d)(?:19|20)\d{2}(?!\d)',' '.join(dates))
    dissertation_notes=subfields('502','a')+subfields('502','b')+subfields('502','c')+subfields('502','d')
    institution=first('502','c')
    if not institution:
        for note in dissertation_notes:
            match=re.search(r'(Johannes Gutenberg.Universit.t Mainz|Universit.t[^,;]+|Hochschule[^,;]+)',note,re.I)
            if match:institution=match.group(1);break
    rtype='Dissertation' if dissertation_notes else ''
    identifier=next(((' '.join((c.text or '').split())) for c in record.findall('m:controlfield',ns) if c.get('tag')=='001'),'')
    return {'title':title,'authors':author,'year':years[0] if years else (first('502','d') or ''),
      'institution':institution,'thesisType':rtype, 'publisher':first('264','b') or first('260','b'),
      'isbn':first('020','a'),'url':'https://d-nb.info/'+identifier if identifier.isdigit() else '',
      'language':first('041','a'),'source':'Deutsche Nationalbibliothek',
      'metadataExtra':{'dnbId':identifier,'dissertationNotes':dissertation_notes}}

def metadata_dnb_sru_xml(raw_xml):
    """Parse SRU records containing MARC21 XML; no third-party dependency."""
    if isinstance(raw_xml,str):raw_xml=raw_xml.encode('utf-8')
    if len(raw_xml)>2_000_000:raise ValueError('DNB-Antwort zu groß')
    root=ET.fromstring(raw_xml)
    marc='{http://www.loc.gov/MARC21/slim}record'
    return [(metadata_dnb_marc(m),{'xmlSource':'DNB SRU MARC21','record':ET.tostring(m,encoding='unicode')[:12000]}) for m in root.iter(marc)]

def metadata_extra(source, raw):
    """Preserve provider-specific available descriptive metadata, not just APA fields.
    Remove potentially huge references/abstract inverted indexes; limit payload per result."""
    banned={'reference','referenced_works','abstract_inverted_index','counts_by_year','related_works','ngrams_url'}
    extra={k:v for k,v in raw.items() if k not in banned and v not in (None,'',[],{})}
    serialized=json.dumps(extra,ensure_ascii=False,default=str)
    if len(serialized)>35000:
        extra={k:v for k,v in extra.items() if len(json.dumps(v,ensure_ascii=False,default=str))<3000}
    return {source:extra}

def metadata_comprehensive(title='',year='',authors='',doi='',reference_type=''):
    title=' '.join(str(title or '').split());year=str(year or '').strip();doi=str(doi or '').strip()
    doi=re.sub(r'^https?://(?:dx\.)?doi\.org/','',doi,flags=re.I)
    if not title and not doi: raise ValueError('Titel oder DOI erforderlich')
    if len(title)>500 or not re.fullmatch(r'\d{4}|',year) or len(str(authors))>1000:raise ValueError('Ungültige bibliografische Angaben')
    if doi and not re.fullmatch(r'10\.\d{4,9}/[^\s<>]{1,250}',doi,re.I):raise ValueError('Ungültige DOI')
    candidates=[];errors=[];probed=[]
    def add(rec,raw,source):
        if not rec.get('title'):return
        if doi and rec.get('doi') and rec['doi'].lower()!=doi.lower():return
        # By DOI the provider record identifies the requested publication. By title, require plausibility.
        score=enrich_title_similarity(rec.get('title'),title) if title else 1
        ry=str(rec.get('year') or '')
        surname=enrich_surname(rec.get('authors'))
        target_surname=enrich_surname(authors)
        if not doi or source=='Open Library':
            if score<.73 or (year and ry and abs(int(year)-int(ry))>1):return
            if target_surname and surname and target_surname!=surname:return
        rec['titleSimilarity']=score
        rec['match']='doi' if doi and rec.get('doi','').lower()==doi.lower() else ('strong' if score>=.985 and year and year==ry and target_surname and target_surname==surname else 'review')
        rec['metadataExtra']={**rec.get('metadataExtra',{}),**metadata_extra(source,raw)}
        rec['source']=source
        candidates.append(rec)
    queries=[]
    if doi:
      queries=[('Crossref','https://api.crossref.org/works/'+quote(doi,safe='')),
               ('OpenAlex','https://api.openalex.org/works/https://doi.org/'+quote(doi,safe=''))]
    else:
      queries=[('Crossref','https://api.crossref.org/works?'+urlencode({'query.bibliographic':title,'rows':12})),
               ('OpenAlex','https://api.openalex.org/works?'+urlencode({'search':title,'per-page':12}))]
    if title and reference_type in ('Book','Book Section','Generic',''):
      queries.append(('Open Library','https://openlibrary.org/search.json?'+urlencode({'title':title,'limit':12})))
    # Thesis-focused library search. DNB catalog records often have no DOI.
    if title and reference_type in ('Thesis','Generic',''):
      surname=enrich_surname(authors).replace('\"','')
      phrase=' '.join(title.split()[:7]).replace('\"',' ')
      cql='per='+surname if surname else 'tit='+phrase
      queries.append(('Deutsche Nationalbibliothek','https://services.dnb.de/sru/dnb?'+urlencode({
        'version':'1.1','operation':'searchRetrieve','query':cql,'recordSchema':'MARC21-xml','maximumRecords':'12'})))
    for provider,url in queries:
      try:
        if provider=='Deutsche Nationalbibliothek':
          request=Request(url,headers={'User-Agent':'DIERS RefHub/0.14.0 (metadata lookup)','Accept':'application/xml'})
          with urlopen(request,timeout=18) as response:
            xml=response.read(2_000_001)
          for normal,raw in metadata_dnb_sru_xml(xml):
            add(normal,raw,provider)
          probed.append(provider)
          continue
        data=enrich_get_json(url);probed.append(provider)
        if provider=='Crossref':items=[data.get('message',{})] if doi else (data.get('message') or {}).get('items',[])
        elif provider=='OpenAlex':items=[data] if doi else data.get('results',[])
        else:items=data.get('docs',[])
        for m in items:
          if not isinstance(m,dict):continue
          normal=metadata_crossref(m) if provider=='Crossref' else metadata_openalex(m) if provider=='OpenAlex' else metadata_openlibrary(m)
          add(normal,m,provider)
      except (HTTPError,URLError,TimeoutError,OSError,ValueError,KeyError,TypeError,json.JSONDecodeError) as exc:
        errors.append(provider+': '+str(exc)[:180])
    # Combine complementary fields from providers only when they identify the exact same DOI.
    # Catalog records without a DOI remain separate (ISBN may refer to a different edition).
    unified=[];doi_index={}
    for entry in candidates:
        key=str(entry.get('doi') or '').lower().strip()
        if key and key in doi_index:
            original=doi_index[key]
            for field in METADATA_FIELDS:
                if not original.get(field) and entry.get(field):original[field]=entry[field]
            original['metadataExtra'].update(entry.get('metadataExtra') or {})
            if not original.get('authorsStructured') and entry.get('authorsStructured'):
                original['authorsStructured']=entry['authorsStructured']
            original.setdefault('authorOrcidMatches',[]).extend(entry.get('authorOrcidMatches') or [])
            original['source']=' + '.join(dict.fromkeys((original['source']+' + '+entry['source']).split(' + ')))
            original['titleSimilarity']=max(original.get('titleSimilarity',0),entry.get('titleSimilarity',0))
        else:
            unified.append(entry)
            if key:doi_index[key]=entry
    candidates=unified
    # Enrich only an already structured Crossref author, using exact visible-name matching.
    # Never infer family/given from an OpenAlex display name or align solely by position.
    for entry in candidates:
        people=entry.get('authorsStructured') or []
        linked=entry.get('authorOrcidMatches') or []
        if people and linked:
            counts={}
            for match in linked:
                key=enrich_identity_text(match.get('display'))
                counts.setdefault(key,[]).append(match.get('orcid') or '')
            for person in people:
                key=enrich_identity_text(' '.join([person['given'],person['family']]))
                values=counts.get(key,[])
                if not person['orcid'] and len(values)==1 and values[0]:person['orcid']=values[0]
    candidates.sort(key=lambda c:(c.get('match')=='doi',c.get('match')=='strong',c.get('titleSimilarity',0),sum(bool(c.get(k)) for k in METADATA_FIELDS)),reverse=True)
    return {'candidates':candidates[:25],'errors':errors,'providers':probed,'searchedBy':'DOI' if doi else 'Titel/Autor/Jahr',
            'note':'Kataloginformationen (auch zu Dissertationen) koennen abweichende Ausgaben betreffen; vor Uebernahme pruefen.'}


# Browser-independent local settings. Stored beside bibliographic data in SQLite.
WORKSPACE_KEYS = {'research': 'workspace_research_v1', 'profiles': 'workspace_profiles_v1'}
WORKSPACE_LIMITS = {'research': 500, 'profiles': 100}

def workspace_read():
    with SQLITE_LOCK, storage_connect() as db:
        result={}
        for kind,key in WORKSPACE_KEYS.items():
            row=db.execute('SELECT value FROM app_state WHERE key=?',(key,)).fetchone()
            result[kind]=json.loads(row[0]) if row else None
        return result

def workspace_validate(kind, items):
    if kind not in WORKSPACE_KEYS:raise ValueError('Unbekannter Datentyp')
    if not isinstance(items,list) or len(items)>WORKSPACE_LIMITS[kind]:raise ValueError('Ungültige Anzahl')
    seen=set()
    for item in items:
        if not isinstance(item,dict):raise ValueError('Datensatz muss ein Objekt sein')
        ident=item.get('id')
        if not isinstance(ident,str) or not re.fullmatch(r'[A-Za-z0-9_-]{3,110}',ident):raise ValueError('Ungültige ID')
        if ident in seen:raise ValueError('Doppelte ID')
        seen.add(ident)
        if kind=='research':
            if item.get('source') not in ('PubMed','Europe PMC','OpenAlex'):raise ValueError('Unbekannte Recherchequelle')
            if not isinstance(item.get('query'),str) or not 1<=len(item['query'])<=600:raise ValueError('Ungültiger Suchstring')
            if not isinstance(item.get('filters',{}),dict):raise ValueError('Ungültige Filter')
            if not isinstance(item.get('timestamp'),str) or len(item['timestamp'])>50:raise ValueError('Ungültiger Zeitpunkt')
            for k in ('total','loaded'):
                if not isinstance(item.get(k),int) or item[k]<0:raise ValueError('Ungültige Trefferzahl')
        else:
            if not isinstance(item.get('name'),str) or not 1<=len(item['name'].strip())<=100:raise ValueError('Ungültiger Profilname')
            if item.get('mode') not in ('apa','fields') or item.get('scope') not in ('all','group','smart','combination'):raise ValueError('Ungültiges Profilformat')
            if not isinstance(item.get('fields'),list):raise ValueError('Ungültige Feldliste')
            if item.get('outputFormat','txt') not in ('txt','html','docx','pdf','csv','tsv','ris','bib'):raise ValueError('Ungültiges Profil-Dateiformat')
            if item.get('mode')!='apa' and item.get('outputFormat','txt') in ('html','docx','pdf'):raise ValueError('Dateiformat erfordert Literaturverzeichnis-Modus')
            if item.get('scope') != 'all' and (not isinstance(item.get('group'),str) or not item['group'].strip() or len(item['group'])>160):raise ValueError('Referenzbereich unvollständig')
            if not isinstance(item.get('subtitle',''),str) or len(item.get('subtitle',''))>240:raise ValueError('Ungültiger Untertitel')
            if not isinstance(item.get('templateId','default'),str) or not (item.get('templateId','default')=='default' or re.fullmatch(r'[a-f0-9]{64}',item.get('templateId','default'))):raise ValueError('Ungültige Vorlagen-ID')
            name=item.get('outputName','')
            if not isinstance(name,str) or len(name)>120 or (name and not re.fullmatch(r'[A-Za-z0-9 _.-]{1,120}',name)):raise ValueError('Ungültiger Exportdateiname')
            rules=item.get('formatRules')
            if rules is not None:
                if not isinstance(rules,dict):raise ValueError('Ungültige Formatregeln')
                allowed={'authors','year','title','journal','doi','pmid','pmcid','isbn','issn','publisher','volume','issue','pages','abstract','keywords','language','url','type','notes','readStatus'}
                f=rules.get('fields',[])
                if not isinstance(f,list) or not 1<=len(f)<=45 or len(set(str(k) for k in f))!=len(f):raise ValueError('Ungültige Feldreihenfolge')
                if any(not isinstance(k,str) or not (k in allowed or (k.startswith('custom:') and 1<=len(k)<=120)) for k in f):raise ValueError('Unbekanntes Formatfeld')
                if not isinstance(rules.get('separator',''),str) or len(rules.get('separator',''))>40:raise ValueError('Ungültiges Trennzeichen')
                if rules.get('recordSeparator','\n\n') not in ('\n','\n\n'):raise ValueError('Ungültige Datensatztrennung')
                if rules.get('missing','omit') not in ('omit','placeholder'):raise ValueError('Ungültige Leerfeldregel')
                if rules.get('sort','title') not in ('title','year','authors','sequence'):raise ValueError('Ungültige Sortierung')
                if rules.get('authorStyle','as-is') not in ('as-is','first'):raise ValueError('Ungültiges Autorenformat')
                if not isinstance(rules.get('numbered',True),bool):raise ValueError('Ungültige Nummerierung')

    return items

def workspace_save(kind, items, migration=False):
    workspace_validate(kind,items)
    payload=json.dumps(items,ensure_ascii=False,separators=(',',':'))
    if len(payload.encode('utf-8'))>800_000:raise ValueError('Datenmenge zu groß')
    with SQLITE_LOCK, storage_connect() as db:
        key=WORKSPACE_KEYS[kind]
        if migration:
            existing=db.execute('SELECT value FROM app_state WHERE key=?',(key,)).fetchone()
            if existing is not None:
                return {'saved':False,'migrated':False,'items':json.loads(existing[0])}
        db.execute('INSERT INTO app_state(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',(key,payload))
        db.commit()
    return {'saved':True,'count':len(items),'migrated':bool(migration)}


# Local-only saved output folders for export profiles (EXP-07).
# The browser never supplies a filesystem path. Only a native OS picker can approve one.
EXPORT_TARGETS_KEY = 'export_profile_destinations_v1'
EXPORT_PROFILE_ID_RX = re.compile(r'^profile-[0-9]{6,20}-[a-z0-9]{3,12}$')
EXPORT_EXTENSIONS = {'txt','html','docx','pdf','csv','tsv','ris','bib'}

def export_profile_lookup(profile_id):
    if not isinstance(profile_id,str) or not EXPORT_PROFILE_ID_RX.fullmatch(profile_id):
        raise ValueError('Ungültige Exportprofil-ID')
    state=workspace_read().get('profiles') or []
    match=next((x for x in state if x.get('id')==profile_id),None)
    if not match:raise ValueError('Das Exportprofil ist nicht in SQLite gespeichert')
    return match

def export_target_read():
    with SQLITE_LOCK, storage_connect() as db:
        row=db.execute('SELECT value FROM app_state WHERE key=?',(EXPORT_TARGETS_KEY,)).fetchone()
        return json.loads(row[0]) if row else {}

def export_target_set(profile_id, folder):
    export_profile_lookup(profile_id)
    folder=Path(folder).expanduser().resolve(strict=True)
    if not folder.is_dir():raise ValueError('Ziel muss ein vorhandener Ordner sein')
    if not os.access(folder,os.W_OK):raise ValueError('Keine Schreibrechte für den Zielordner')
    with SQLITE_LOCK, storage_connect() as db:
        row=db.execute('SELECT value FROM app_state WHERE key=?',(EXPORT_TARGETS_KEY,)).fetchone()
        targets=json.loads(row[0]) if row else {}
        targets[profile_id]=str(folder)
        db.execute('INSERT INTO app_state(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
                   (EXPORT_TARGETS_KEY,json.dumps(targets,ensure_ascii=False)))
        db.commit()
    return str(folder)

def export_target_choose():
    # The selection occurs on the user's actual Windows desktop, not in the web page.
    import tkinter as tk
    from tkinter import filedialog
    root=tk.Tk();root.withdraw();root.attributes('-topmost',True)
    try:return filedialog.askdirectory(parent=root,title='Zielordner für DIERS RefHub Exportprofil wählen',mustexist=True)
    finally:root.destroy()

def export_target_save(data):
    if not isinstance(data,dict):raise ValueError('Ungültige Exporteinstellungen')
    p=export_profile_lookup(data.get('profileId'))
    fmt=data.get('format')
    if fmt not in EXPORT_EXTENSIONS or p.get('outputFormat','txt')!=fmt:raise ValueError('Dateiformat stimmt nicht mit dem Profil überein')
    if p.get('mode')!='apa' and fmt in ('html','docx','pdf'):raise ValueError('Unzulässiges Ausgabeformat')
    target=export_target_read().get(p['id'])
    if not target:raise ValueError('Kein Zielordner für dieses Profil gewählt')
    folder=Path(target).resolve(strict=True)
    if not folder.is_dir():raise ValueError('Der gespeicherte Zielordner existiert nicht mehr')
    if fmt in ('docx','pdf'):
        doc=data.get('document')
        if not isinstance(doc,dict) or not isinstance(doc.get('entries'),list) or not 1<=len(doc['entries'])<=5000:
            raise ValueError('Ungültiges Dokument')
        if doc.get('templateId','default') != p.get('templateId','default'):
            raise ValueError('Word-Vorlage stimmt nicht mit dem Profil überein')
        binary=make_docx(template_path(p.get('templateId','default')),doc)
        if fmt=='pdf':binary=make_pdf(binary)
    else:
        content=data.get('content')
        if not isinstance(content,str) or not content.strip():raise ValueError('Keine Exportdaten')
        binary=content.encode('utf-8-sig' if fmt in ('csv','tsv') else 'utf-8')
    if not 0<len(binary)<=15_000_000:raise ValueError('Ausgabedatei zu groß oder leer')
    basename=p.get('outputName') or 'DIERS_RefHub_Referenzen'
    if not re.fullmatch(r'[A-Za-z0-9 _.-]{1,120}',basename) or basename in ('.','..'):
        raise ValueError('Ungültiger Exportdateiname')
    # Exclusive creation: never overwrite existing bibliographic exports.
    for i in range(1,1000):
        filename=f'{basename}{"" if i==1 else " ("+str(i)+")"}.{fmt}'
        destination=folder/filename
        try:
            with destination.open('xb') as f:f.write(binary)
            return {'saved':True,'filename':filename,'folder':str(folder),'bytes':len(binary)}
        except FileExistsError:continue
    raise ValueError('Zielordner enthält zu viele gleichnamige Exporte')

# Only installed local templates are selectable; never accept arbitrary filesystem paths.
TEMPLATE_DIR=DATA_DIR / 'WordTemplates'
TEMPLATE_NAME_RX=re.compile(r'^[a-f0-9]{64}\.dotx$')

def list_word_templates():
    files=[{'id':'default','name':'ExportTemplate.dotx (Standard)'}]
    if TEMPLATE_DIR.exists():
        for p in sorted(TEMPLATE_DIR.glob('*.dotx')):
            if TEMPLATE_NAME_RX.fullmatch(p.name):
                files.append({'id':p.stem,'name':p.name[:12]+'… (eigene Vorlage)'})
    return files

def template_path(template_id):
    if template_id in (None,'','default'):return BASE/'ExportTemplate.dotx'
    if not isinstance(template_id,str) or not re.fullmatch('[a-f0-9]{64}',template_id):raise WordExportError('Unbekannte Word-Vorlage')
    p=TEMPLATE_DIR/(template_id+'.dotx')
    if not p.is_file():raise WordExportError('Word-Vorlage nicht gefunden')
    return p

def import_template(data):
    if not isinstance(data,(bytes,bytearray)) or not 100<=len(data)<=5_000_000:raise WordExportError('Ungültige DOTX-Dateigröße')
    try:
        with zipfile.ZipFile(BytesIO(data)) as z:
            if z.testzip() is not None:raise WordExportError('Vorlage ist beschädigt')
            if sum(x.file_size for x in z.infolist())>20_000_000:raise WordExportError('Vorlage ist zu groß')
            ct=z.read('[Content_Types].xml')
            if b'application/vnd.openxmlformats-officedocument.wordprocessingml.template.main+xml' not in ct:raise WordExportError('Bitte eine echte DOTX-Datei auswählen')
            doc=z.read('word/document.xml').decode('utf-8')
            if 'REFHUB_REFERENCES' not in doc and re.search(r'<w:t(?:\s[^>]*)?>[^<\s]+</w:t>',re.search(r'<w:body[^>]*>(.*?)</w:body>',doc,re.S).group(1) if '<w:body' in doc else '',re.S):
                raise WordExportError('Eigene DOTX benötigt die Einfügemarke REFHUB_REFERENCES im Dokumenttext')
    except (zipfile.BadZipFile,KeyError,AttributeError,UnicodeDecodeError) as e:
        raise WordExportError('Ungültige DOTX-Datei') from e
    ident=hashlib.sha256(data).hexdigest()
    TEMPLATE_DIR.mkdir(parents=True,exist_ok=True)
    path=TEMPLATE_DIR/(ident+'.dotx')
    if not path.exists():
        temp=path.with_suffix('.tmp')
        temp.write_bytes(data);temp.replace(path)
    return {'id':ident,'saved':True}

class Handler(BaseHTTPRequestHandler):
    def word_local_request_allowed(self):
        # Explicit Host validation protects the new read-only Word routes against
        # browser DNS-rebinding, including no-Origin GET requests.
        port=self.server.server_address[1]
        return self.headers.get('Host','').lower() in (f'127.0.0.1:{port}',f'localhost:{port}') and local_origin_allowed(self.headers)

    def send_payload(self, status, body, content_type='application/json; charset=utf-8'):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/api/export-targets':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            try:
                profile_id=parse_qs(urlsplit(self.path).query).get('profileId',[''])[0]
                export_profile_lookup(profile_id)
                folder=export_target_read().get(profile_id,'')
                self.send_payload(200,json.dumps({'folder':folder},ensure_ascii=False).encode('utf-8'))
            except (ValueError,OSError) as exc:self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/word/live/references':
            if not self.word_local_request_allowed():self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                args=parse_qs(urlsplit(self.path).query)
                data=get_live_library(word_identity=True)
                if not data.get('initialized'):raise ValueError('Bibliothek nicht initialisiert')
                if args.get('libraryId',[''])[0] not in ('',data['libraryId']):raise ValueError('Falsche RefHub-Bibliothek')
                wanted=args.get('ids',[''])[0]
                if wanted:
                    ids=wanted.split(',')
                    if len(ids)>100:raise ValueError('Zu viele IDs')
                    from refhub_word_live import reference_id
                    for i in ids:reference_id(i)
                    by_id={r['id']:r for r in data['refs']}
                    if any(i not in by_id for i in ids):raise ValueError('Referenz nicht in der Bibliothek')
                    found=[find_references([by_id[i]])[0] for i in ids]
                else:found=find_references(data.get('refs',[]),args.get('q',[''])[0])
                result={'libraryId':data['libraryId'],'references':found,'styles':csl_styles()+list(STYLES)}
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValueError,TypeError) as exc:self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/word/templates':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            self.send_payload(200,json.dumps({'templates':list_word_templates()},ensure_ascii=False).encode('utf-8'));return

        if path == '/api/metadata/comprehensive':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            args=parse_qs(urlsplit(self.path).query)
            try:
                result=metadata_comprehensive(*[args.get(k,[''])[0] for k in ('title','year','authors','doi','type')])
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except ValueError as exc:self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/metadata/by-doi':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            args=parse_qs(urlsplit(self.path).query)
            try:
                result=enrich_by_existing_doi(args.get('doi',[''])[0])
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except ValueError as exc:self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/metadata/enrich':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            args=parse_qs(urlsplit(self.path).query)
            try:
                result=enrich_metadata(args.get('title',[''])[0],args.get('year',[''])[0],args.get('authors',[''])[0])
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except ValueError as e:self.send_payload(400,json.dumps({'error':str(e)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/fulltext/preview':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            args=parse_qs(urlsplit(self.path).query)
            try:
                payload=ft_preview_content(args.get('id',[''])[0])
                self.send_response(200)
                self.send_header('Content-Type','application/pdf')
                self.send_header('Content-Disposition','inline; filename="RefHub-Vorschau.pdf"')
                self.send_header('Content-Length',str(len(payload)))
                self.send_header('Cache-Control','no-store')
                self.send_header('X-Content-Type-Options','nosniff')
                self.send_header('X-Frame-Options','SAMEORIGIN')
                self.send_header('Content-Security-Policy',"frame-ancestors 'self'")
                self.end_headers()
                self.wfile.write(payload)
            except ValueError as exc:
                self.send_payload(404,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/fulltext/discover':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            params=parse_qs(urlsplit(self.path).query)
            try:
                output=fulltext_discover(params.get('doi',[''])[0])
                self.send_payload(200,json.dumps(output,ensure_ascii=False).encode('utf-8'))
            except ValueError as err:
                self.send_payload(400,json.dumps({'error':str(err)},ensure_ascii=False).encode('utf-8'))
            except HTTPError as err:
                code=404 if err.code==404 else 429 if err.code==429 else 502
                self.send_payload(code,json.dumps({'error': 'Kein OpenAlex-Datensatz zur DOI gefunden' if code==404 else 'OpenAlex-Abruf fehlgeschlagen (HTTP '+str(err.code)+')'},ensure_ascii=False).encode('utf-8'))
            except (URLError,TimeoutError,OSError,json.JSONDecodeError) as err:
                self.send_payload(502,json.dumps({'error':'Volltextsuche nicht erreichbar: '+str(err)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/openalex/search':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            params=parse_qs(urlsplit(self.path).query)
            try:
                term=params.get('term',[''])[0];raw_start=params.get('retstart',['0'])[0];raw_max=params.get('retmax',['100'])[0]
                if not re.fullmatch(r'\d{1,3}',raw_max) or not re.fullmatch(r'\d{1,4}',raw_start):raise ValueError('Ungültige Startposition oder Seitengröße')
                output=openalex_search(term,int(raw_start),int(raw_max))
                self.send_payload(200,json.dumps(output,ensure_ascii=False).encode('utf-8'))
            except ValueError as err:
                self.send_payload(400,json.dumps({'error':str(err)},ensure_ascii=False).encode('utf-8'))
            except HTTPError as err:
                code=429 if err.code==429 else 502
                self.send_payload(code,json.dumps({'error':'OpenAlex HTTP '+str(err.code)+' – '+('Anfragelimit erreicht' if code==429 else 'Upstream-Abfrage fehlgeschlagen')},ensure_ascii=False).encode('utf-8'))
            except (URLError,TimeoutError,OSError,json.JSONDecodeError) as err:
                self.send_payload(502,json.dumps({'error':'OpenAlex derzeit nicht erreichbar: '+str(err)},ensure_ascii=False).encode('utf-8'))
            except Exception as err:
                print('OpenAlex search error:',repr(err),flush=True)
                self.send_payload(500,b'{"error":"OpenAlex: unerwarteter Serverfehler"}')
            return
        if path == '/api/europepmc/search':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            params=parse_qs(urlsplit(self.path).query)
            try:
                term=params.get('term',[''])[0];raw_start=params.get('retstart',['0'])[0];raw_max=params.get('retmax',['100'])[0]
                if not re.fullmatch(r'\d{1,3}',raw_max) or not re.fullmatch(r'\d{1,4}',raw_start):raise ValueError('Ungültige Seitengröße oder Startposition')
                output=europepmc_search(term,int(raw_start),int(raw_max),params.get('cursorMark',[None])[0])
                self.send_payload(200,json.dumps(output,ensure_ascii=False).encode('utf-8'))
            except ValueError as err:
                code=502 if isinstance(err,json.JSONDecodeError) or 'unvollständige Antwort' in str(err) or 'leeren Ergebnisblock' in str(err) else 400
                self.send_payload(code,json.dumps({'error':str(err)},ensure_ascii=False).encode())
            except (HTTPError,URLError,TimeoutError,OSError,json.JSONDecodeError) as err:
                self.send_payload(502,json.dumps({'error':'Europe PMC nicht erreichbar: '+str(err)},ensure_ascii=False).encode())
            except Exception as err:
                # Always return a structured error instead of closing the connection without a response.
                print('Europe PMC parser error:', repr(err), flush=True)
                self.send_payload(500,json.dumps({'error':'Europe PMC: Fehler beim Verarbeiten der Metadaten. Details im Serverfenster.'},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/pubmed/search':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            params=parse_qs(urlsplit(self.path).query)
            term=params.get('term',[''])[0]
            try:
                raw_start=params.get('retstart',['0'])[0]
                raw_max=params.get('retmax',['20'])[0]
                if not re.fullmatch(r'\d{1,3}',raw_max):raise ValueError('Ungültige Seitengröße')
                if not re.fullmatch(r'\d{1,4}',raw_start):raise ValueError('Ungültiger Startindex')
                output=pubmed_search(term,int(raw_start),int(raw_max))
                self.send_payload(200,json.dumps(output,ensure_ascii=False).encode('utf-8'))
            except ValueError as err:
                self.send_payload(400,json.dumps({'error':str(err)},ensure_ascii=False).encode())
            except (HTTPError,URLError,TimeoutError,OSError,ET.ParseError,KeyError,json.JSONDecodeError) as err:
                self.send_payload(502,json.dumps({'error':'PubMed-Abruf nicht möglich: '+str(err)},ensure_ascii=False).encode())
            return
        if path == '/api/combination-groups':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            self.send_payload(200,json.dumps({'groups':combination_groups_list()},ensure_ascii=False).encode());return
        if path == '/api/smart-groups':
            if not local_origin_allowed(self.headers):
                self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            self.send_payload(200,json.dumps({'groups':smart_groups_list()},ensure_ascii=False).encode());return
        if path == '/api/workspace':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            self.send_payload(200,json.dumps(workspace_read(),ensure_ascii=False).encode('utf-8'));return
        if path == '/api/evaluation/report':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            query=parse_qs(urlsplit(self.path).query,keep_blank_values=True)
            pid=query['project_id'][0] if 'project_id' in query else None
            try:self.send_payload(200,json.dumps(project_report(storage_connect,pid),ensure_ascii=False).encode('utf-8'))
            except ValidationError as exc:self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode())
            return
        if path == '/api/evaluation/projects':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            self.send_payload(200,json.dumps({'projects':list_projects(storage_connect)},ensure_ascii=False).encode());return
        if path == '/api/evaluation/consensus/history':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            cid=parse_qs(urlsplit(self.path).query).get('consensus_id',[''])[0]
            try:self.send_payload(200,json.dumps({'events':list_consensus_history(storage_connect,cid)},ensure_ascii=False).encode())
            except ValidationError as exc:self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode())
            return
        if path == '/api/evaluation/consensus':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            pid=parse_qs(urlsplit(self.path).query).get('project_id',[''])[0]
            try:self.send_payload(200,json.dumps({'consensus':list_consensus(storage_connect,pid)},ensure_ascii=False).encode())
            except ValidationError as exc:self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode())
            return
        if path == '/api/evaluation/schemas':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            self.send_payload(200,json.dumps({'schemas':list_schemas(storage_connect)},ensure_ascii=False).encode());return
        if path == '/api/evaluation/assessments':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            ref_id=parse_qs(urlsplit(self.path).query).get('ref_id',[''])[0]
            self.send_payload(200,json.dumps({'assessments':list_evaluations(storage_connect,ref_id)},ensure_ascii=False).encode());return
        if path == '/api/evaluation/audit':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            assessment_id=parse_qs(urlsplit(self.path).query).get('assessment_id',[''])[0]
            try:
                self.send_payload(200,json.dumps({'events':list_audit(storage_connect,assessment_id)},ensure_ascii=False).encode());return
            except ValidationError as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode());return
        if path == '/api/health':
            self.send_payload(200, b'{"app":"DIERS RefHub","version":"0.16.6","service":"ok"}')
            return
        if path == '/api/data/info':
            self.send_payload(200, json.dumps({'data_directory':str(DATA_DIR),'database_exists':SQLITE_DB.is_file(),'pdf_directory':str(PDF_BASE)},ensure_ascii=False).encode());return
        if path == '/api/library':
            if not local_origin_allowed(self.headers):
                self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            self.send_payload(200,json.dumps(get_live_library(),ensure_ascii=False).encode('utf-8'));return
        if path in ('/api/storage/status', '/api/storage/latest'):
            if not local_origin_allowed(self.headers):
                self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            with SQLITE_LOCK, storage_connect() as db:
                row=db.execute('SELECT id, saved_at, refs_count, groups_count, payload FROM library_snapshots ORDER BY id DESC LIMIT 1').fetchone()
                count=db.execute('SELECT count(*) FROM library_snapshots').fetchone()[0]
            if path.endswith('/status'):
                result={'has_backup': bool(row),'versions': count,'latest': {'id':row[0],'saved_at':row[1],'refs_count':row[2],'groups_count':row[3]} if row else None}
            else:
                if not row:self.send_payload(404,b'{"error":"Noch keine SQLite-Sicherung vorhanden"}');return
                result=json.loads(row[4]);result['_backup']={'id':row[0],'saved_at':row[1]}
            self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'));return
        if path in ('/', '/index.html'):
            self.send_payload(200, HTML.read_bytes(), 'text/html; charset=utf-8')
            return
        if path.startswith('/api/pdfs/'):
            refid=path[len('/api/pdfs/'):]
            if not validate_refid(refid):
                self.send_payload(400,b'{"error":"Ungueltige Referenz-ID"}');return
            with PDF_LOCK:
                index=load_pdf_index()
                items=[x for x in index.get(refid,[]) if (PDF_BASE/x['filename']).is_file()]
            self.send_payload(200,json.dumps({'attachments':items},ensure_ascii=False).encode());return
        provider = None
        if path.startswith('/api/crossref/'):
            provider, encoded = 'Crossref', path[len('/api/crossref/'):]
        elif path.startswith('/api/openalex/'):
            provider, encoded = 'OpenAlex', path[len('/api/openalex/'):]
        else:
            self.send_payload(404, b'{"error":"Unbekannter Pfad"}')
            return
        doi = unquote(encoded)
        if not doi.startswith('10.') or '/' not in doi or len(doi) > 300:
            self.send_payload(400, b'{"error":"Ungueltige DOI"}')
            return
        # Never forward arbitrary URLs: only DOI to fixed official metadata endpoints.
        escaped = quote(doi, safe='')
        url = ('https://api.crossref.org/works/' + escaped if provider == 'Crossref'
               else 'https://api.openalex.org/works/https://doi.org/' + escaped)
        try:
            req = Request(url, headers={'Accept':'application/json','User-Agent':'DIERS-RefHub-Prototype/0.3 (metadata lookup)'})
            with urlopen(req, timeout=15) as response:
                payload = response.read(5_000_001)
                if len(payload) > 5_000_000:
                    raise ValueError('API-Antwort zu gross')
            json.loads(payload)
            self.send_payload(200, payload)
        except HTTPError as exc:
            self.send_payload(exc.code, json.dumps({'error': f'{provider}: HTTP {exc.code}'}).encode())
        except (URLError, TimeoutError, OSError, ValueError) as exc:
            msg = str(exc)
            print(f'[{provider}] {msg}', flush=True)
            self.send_payload(502, json.dumps({'error': f'{provider}: {msg}'}, ensure_ascii=False).encode())

    def do_POST(self):
        path=urlsplit(self.path).path
        if path == '/api/word/styles':
            if not self.word_local_request_allowed() or self.headers.get_content_type()!='application/json':self.send_payload(403,b'{}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 2<=size<=3_000_000:raise ValueError('Ungültige Anfragelänge')
                body=json.loads(self.rfile.read(size).decode('utf-8'))
                action=body['action']
                if action=='list':result={'styles':style_manager.installed()}
                elif action=='search':result={'results':style_manager.catalogue(body['q'])}
                elif action=='download':result=style_manager.download(body['path'])
                elif action=='import':
                    import base64
                    result=style_manager.install(base64.b64decode(body['content'],validate=True))
                elif action=='remove':result=style_manager.hide(body['id'])
                else:raise ValueError('Unbekannte Aktion')
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValueError,TypeError,KeyError,OSError,RuntimeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/word/live/render':
            if not self.word_local_request_allowed():self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 2 <= size <= 100_000:raise ValueError('Ungültige Anfragelänge')
                body=json.loads(self.rfile.read(size).decode('utf-8'))
                if not isinstance(body,dict):raise ValueError('Ungültige Anfrage')
                data=get_live_library(word_identity=True)
                if not data.get('initialized'):raise ValueError('Bibliothek nicht initialisiert')
                if body.get('libraryId','') not in ('',data['libraryId']):raise ValueError('Falsche RefHub-Bibliothek')
                result=render_document(data['refs'],body.get('ids'),body.get('style','apa'))
                result['libraryId']=data['libraryId']
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValueError,TypeError,KeyError,UnicodeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path in ('/api/export-targets/select','/api/export/target'):
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 2<=size<=3_000_000:raise ValueError('Ungültige Exportanfrage')
                obj=json.loads(self.rfile.read(size).decode('utf-8'))
                if path.endswith('/select'):
                    profile_id=obj.get('profileId')
                    export_profile_lookup(profile_id)
                    chosen=export_target_choose()
                    result={'folder':export_target_set(profile_id,chosen)} if chosen else {'cancelled':True}
                else:
                    result=export_target_save(obj)
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValueError,TypeError,OSError,WordExportError,UnicodeError,RuntimeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/word/templates':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 100<=size<=5_000_000:raise WordExportError('Ungültige Uploadgröße')
                result=import_template(self.rfile.read(size))
                self.send_payload(201,json.dumps(result).encode('utf-8'))
            except (WordExportError,ValueError,OSError) as exc:self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return

        activation=re.fullmatch(r'/api/evaluation/schemas/([A-Za-z0-9-]{3,80})/reactivate',path)
        if activation:
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin not allowed"}');return
            try:
                self.send_payload(200,json.dumps(reactivate_schema(storage_connect,activation.group(1)),ensure_ascii=False).encode('utf-8'))
            except ValidationError as exc:
                self.send_payload(404,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path in ('/api/evaluation/projects','/api/evaluation/consensus'):
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 2<=size<=20000:raise ValidationError('Invalid payload size')
                obj=json.loads(self.rfile.read(size).decode('utf-8'))
                result=save_project(storage_connect,obj) if path.endswith('/projects') else save_consensus(storage_connect,obj)
                self.send_payload(201,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValidationError,ValueError,TypeError,sqlite3.Error,UnicodeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path in ('/api/evaluation/schemas','/api/evaluation/assessments'):
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if size<2 or size>100_000:raise ValidationError('Invalid payload size')
                obj=json.loads(self.rfile.read(size).decode('utf-8'))
                if path.endswith('/schemas'):
                    result=save_schema(storage_connect,obj)
                else:
                    result=save_evaluation(storage_connect,obj)
                self.send_payload(201,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValidationError,ValueError,TypeError,sqlite3.Error,UnicodeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/workspace':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                length=int(self.headers.get('Content-Length','0'))
                if not 2 <= length <= 850_000:raise ValueError('Ungültige Datenmenge')
                data=json.loads(self.rfile.read(length).decode('utf-8'))
                if not isinstance(data,dict):raise ValueError('Ungültiges Format')
                result=workspace_save(data.get('kind'),data.get('items'),data.get('migration') is True)
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValueError,TypeError,UnicodeError,sqlite3.Error) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path in ('/api/export/docx','/api/export/pdf'):
            if not local_origin_allowed(self.headers):
                self.send_payload(403,b'{"error":"Origin nicht erlaubt"}')
                return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if size<2 or size>3_000_000:raise WordExportError('Ungültige Exportdatenmenge')
                payload=json.loads(self.rfile.read(size).decode('utf-8'))
                data=make_docx(template_path(payload.get('templateId','default')),payload)
                if path.endswith('/pdf'):
                    data=make_pdf(data)
                    self.send_payload(200,data,'application/pdf')
                else:
                    self.send_payload(200,data,'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
            except (WordExportError,ValueError,TypeError,UnicodeError,json.JSONDecodeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            except (OSError,zipfile.BadZipFile) as exc:
                self.send_payload(500,json.dumps({'error':'Word-Export nicht verfügbar: '+str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/fulltext/preview':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 2<=size<=2000:raise ValueError('Ungültige Anfragegröße')
                obj=json.loads(self.rfile.read(size))
                result=ft_preview_prepare(obj.get('ref_id'),obj.get('token'))
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValueError,TypeError,KeyError,json.JSONDecodeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/fulltext/download':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 2<=size<=2000:raise ValueError('Ungültige Anfragegröße')
                obj=json.loads(self.rfile.read(size))
                result=ft_save_download(obj.get('ref_id'),obj.get('token'),obj.get('preview_id'))
                self.send_payload(200 if result['already_present'] else 201,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except (ValueError,TypeError,KeyError,json.JSONDecodeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            except (OSError,sqlite3.Error) as exc:
                self.send_payload(500,json.dumps({'error':'PDF konnte nicht gespeichert werden: '+str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        if path == '/api/combination-groups':
            if not local_origin_allowed(self.headers):self.send_payload(403,b'{}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 2<=size<=12000:raise ValueError('Ungültige Datenmenge')
                result=combination_group_save(json.loads(self.rfile.read(size)))
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode());return
            except (ValueError,sqlite3.Error,TypeError) as ex:
                self.send_payload(400,json.dumps({'error':str(ex)},ensure_ascii=False).encode());return
        if path == '/api/smart-groups':
            if not local_origin_allowed(self.headers):
                self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 2<=size<=12000:raise ValueError('Ungültige Datenmenge')
                obj=json.loads(self.rfile.read(size))
                result=smart_group_save(obj)
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode());return
            except (ValueError,sqlite3.Error,TypeError) as ex:
                self.send_payload(400,json.dumps({'error':str(ex)},ensure_ascii=False).encode());return
        if path == '/api/library/merge':
            if not local_origin_allowed(self.headers):
                self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                length=int(self.headers.get('Content-Length','0'))
                if not 2<=length<=16000:raise ValueError('Ungültige Datenmenge')
                data=json.loads(self.rfile.read(length).decode('utf-8'))
                result=merge_existing_references(data)
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode());return
            except (ValueError,UnicodeError,TypeError,sqlite3.Error) as exc:
                self.send_payload(409,json.dumps({'error':str(exc)},ensure_ascii=False).encode());return
        if path in ('/api/library/initialize','/api/library/save'):
            if not local_origin_allowed(self.headers):
                self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                length=int(self.headers.get('Content-Length','0'))
                if length<2 or length>15_000_000:raise ValueError('Ungültige Datenmenge')
                obj=json.loads(self.rfile.read(length).decode('utf-8'))
                result=save_live_library(obj,initialize=path.endswith('initialize'))
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode());return
            except (ValueError,UnicodeError,sqlite3.Error,TypeError) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode());return
        if path == '/api/storage/snapshot':
            if not local_origin_allowed(self.headers):
                self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
            try:
                length=int(self.headers.get('Content-Length','0'))
                if length < 2 or length > 10_000_000: raise ValueError('Ungültige Sicherungsgröße (max. 10 MB)')
                payload=self.rfile.read(length).decode('utf-8')
                obj=json.loads(payload)
                if not isinstance(obj,dict) or not isinstance(obj.get('refs'),list) or not isinstance(obj.get('groups'),list) or not isinstance(obj.get('nextSequence'),int):
                    raise ValueError('Ungültige Bibliotheksstruktur')
                if len(obj['refs'])>100000 or len(obj['groups'])>5000:
                    raise ValueError('Zu viele Datensätze')
                ids=[r.get('id') for r in obj['refs'] if isinstance(r,dict)]
                if len(ids)!=len(obj['refs']) or any(not isinstance(i,str) or not i for i in ids) or len(set(ids))!=len(ids):
                    raise ValueError('Referenz-IDs fehlen oder sind doppelt')
                now=datetime.now(timezone.utc).isoformat(timespec='seconds')
                with SQLITE_LOCK, storage_connect() as db:
                    cursor=db.execute('INSERT INTO library_snapshots(saved_at,payload,refs_count,groups_count) VALUES (?,?,?,?)',
                        (now,payload,len(obj['refs']),len(obj['groups'])))
                    backup_id=cursor.lastrowid
                    db.commit()
                self.send_payload(201,json.dumps({'saved':True,'id':backup_id,'saved_at':now,'refs_count':len(obj['refs'])},ensure_ascii=False).encode());return
            except (ValueError,UnicodeError,json.JSONDecodeError,OverflowError,sqlite3.Error) as exc:
                self.send_payload(400,json.dumps({'error':str(exc)},ensure_ascii=False).encode());return
        if not path.startswith('/api/pdfs/'):
            self.send_payload(404,b'{"error":"Unbekannter Pfad"}');return
        if not local_origin_allowed(self.headers):
            self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
        rest=path[len('/api/pdfs/'):]
        open_match=re.fullmatch(r'([A-Za-z0-9-]{2,100})/open/([a-f0-9]{32})',rest)
        if open_match:
            refid,attachment_id=open_match.groups()
            with PDF_LOCK:
                a=get_attachment(load_pdf_index(),refid,attachment_id)
                target=PDF_BASE/a['filename'] if a else None
                if not target or not target.is_file():
                    self.send_payload(404,b'{"error":"PDF nicht vorhanden"}');return
                try:
                    if os.name=='nt': os.startfile(str(target))
                    elif sys.platform=='darwin': subprocess.Popen(['open',str(target)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                    else: subprocess.Popen(['xdg-open',str(target)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
                except (OSError,ValueError) as exc:
                    self.send_payload(500,json.dumps({'error':str(exc)}).encode());return
            self.send_payload(200,b'{"opened":true}');return
        refid=rest
        if not validate_refid(refid):
            self.send_payload(400,b'{"error":"Ungueltige Referenz-ID"}');return
        try:
            seq=int(self.headers.get('X-Ref-Sequence',''))
            if seq<1 or seq>999999999:raise ValueError()
        except ValueError:
            self.send_payload(400,b'{"error":"Ungueltige Laufnummer"}');return
        author=safe_author(unquote(self.headers.get('X-Ref-Author','Unbekannt')))
        year=self.headers.get('X-Ref-Year','')
        if not re.fullmatch(r'(?:\d{4})?',year):
            self.send_payload(400,b'{"error":"Ungueltiges Jahr"}');return
        try:length=int(self.headers.get('Content-Length','0'))
        except ValueError:length=0
        if length<8 or length>30*1024*1024:
            self.send_payload(413,b'{"error":"PDF muss zwischen 8 Bytes und 30 MB gross sein"}');return
        with SQLITE_LOCK, storage_connect() as db:
            if db.execute('SELECT id FROM references_library WHERE id=?',(refid,)).fetchone() is None:
                self.send_payload(404,b'{"error":"Referenz existiert nicht"}');return
        data=self.rfile.read(length)
        if not data.startswith(b'%PDF-'):
            self.send_payload(415,b'{"error":"Keine PDF-Datei"}');return
        original=unquote(self.headers.get('X-Original-Filename',''))[:200]
        stem=f'{seq}-{author}-{year or "oJ"}'
        with PDF_LOCK:
            PDF_BASE.mkdir(exist_ok=True)
            index=load_pdf_index()
            # A suffix is reserved for each additional attachment; nothing is overwritten.
            allnames={x['filename'] for entries in index.values() for x in entries}
            filename=stem+'.pdf';part=2
            while filename in allnames or (PDF_BASE/filename).exists():
                filename=f'{stem}-{part}.pdf';part+=1
            attachment_id=uuid.uuid4().hex
            tmp=PDF_BASE/(attachment_id+'.upload')
            try:
                tmp.write_bytes(data)
                os.replace(tmp,PDF_BASE/filename)
                a={'id':attachment_id,'filename':filename,'original_filename':original}
                index.setdefault(refid,[]).append(a)
                save_pdf_index(index)
            finally:tmp.unlink(missing_ok=True)
        self.send_payload(201,json.dumps(a,ensure_ascii=False).encode())

    def do_DELETE(self):
        if not local_origin_allowed(self.headers):
            self.send_payload(403,b'{"error":"Origin nicht erlaubt"}');return
        path=urlsplit(self.path).path
        am=re.fullmatch(r'/api/evaluation/assessments/([A-Za-z0-9-]{3,80})',path)
        if am:
            try:
                result=delete_evaluation(storage_connect,am.group(1))
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except ValidationError as exc:
                self.send_payload(404,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        em=re.fullmatch(r'/api/evaluation/schemas/([A-Za-z0-9-]{3,80})',path)
        if em:
            try:
                result=delete_schema(storage_connect,em.group(1))
                self.send_payload(200,json.dumps(result,ensure_ascii=False).encode('utf-8'))
            except ValidationError as exc:
                self.send_payload(404,json.dumps({'error':str(exc)},ensure_ascii=False).encode('utf-8'))
            return
        cm=re.fullmatch(r'/api/combination-groups/([A-Za-z0-9-]{3,80})',path)
        if cm:
            deleted=combination_group_delete(cm.group(1))
            self.send_payload(200 if deleted else 404,b'{"deleted":true}' if deleted else b'{"error":"Nicht gefunden"}');return
        sm=re.fullmatch(r'/api/smart-groups/([A-Za-z0-9-]{3,80})',path)
        if sm:
            try:
                deleted=smart_group_delete(sm.group(1))
                self.send_payload(200 if deleted else 404, b'{"deleted":true}' if deleted else b'{"error":"Nicht gefunden"}')
            except ValueError as exc:
                self.send_payload(409,json.dumps({'error':str(exc)},ensure_ascii=False).encode())
            return
        m=re.fullmatch(r'/api/pdfs/([A-Za-z0-9-]{2,100})/attachments/([a-f0-9]{32})',path)
        if not m:self.send_payload(404,b'{"error":"Unbekannter Pfad"}');return
        refid,aid=m.groups()
        with PDF_LOCK:
            index=load_pdf_index();found=get_attachment(index,refid,aid)
            if not found:self.send_payload(404,b'{"error":"Anhang nicht gefunden"}');return
            index[refid]=[x for x in index[refid] if x['id']!=aid]
            save_pdf_index(index)
            (PDF_BASE/found['filename']).unlink(missing_ok=True)
        self.send_payload(200,b'{"deleted":true}')

    def log_message(self, fmt, *args):
        print('%s - %s' % (self.address_string(), fmt % args), flush=True)

if __name__ == '__main__':
    try:
        migration=setup_data_directory(interactive=True)
        print('RefHub-Datenverzeichnis: '+str(DATA_DIR),flush=True)
        print('Datenstatus: '+str(migration),flush=True)
    except Exception as exc:
        print('FEHLER bei der Datenübernahme: '+str(exc),flush=True)
        raise SystemExit(2)
    for candidate in (PORT, *ALTERNATE_PORTS):
        try:
            server = ThreadingHTTPServer(('127.0.0.1', candidate), Handler)
            PORT = candidate
            break
        except OSError:
            continue
    else:
        raise SystemExit('Alle RefHub-Ports (8850-8854) sind belegt. Bitte alte RefHub-Server beenden.')
    if PORT != 8850:
        print(f'HINWEIS: Port 8850 ist belegt, starte v0.16.6 automatisch auf Port {PORT}.', flush=True)
        print('Browserdaten von Port 8850 sind auf dem Ausweichport nicht sichtbar. Der zentrale lokale SQLite-Datenbestand bleibt unverändert.', flush=True)
    print(f'DIERS RefHub v0.16.6: http://127.0.0.1:{PORT}/', flush=True)
    print('Dieses Fenster offen lassen. Zum Beenden Strg+C druecken.')
    webbrowser.open(f'http://127.0.0.1:{PORT}/')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nBeendet.')
    finally:
        server.server_close()
