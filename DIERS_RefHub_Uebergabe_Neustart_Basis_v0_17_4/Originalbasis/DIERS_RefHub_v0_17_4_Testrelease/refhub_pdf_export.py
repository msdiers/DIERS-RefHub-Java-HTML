"""RefHub Word -> PDF. Keeps temporary-directory cleanup separate from conversion.
On Windows prefer a writable app-local workspace; otherwise user LOCALAPPDATA.
"""
import os, subprocess, tempfile, shutil, traceback
from pathlib import Path
from refhub_word_export import WordExportError

APP_DIR = Path(__file__).resolve().parent

def _is_windows():
    return os.name == 'nt'

def _temp_base():
    bases=[APP_DIR / '.refhub-export-work']
    local=os.environ.get('LOCALAPPDATA')
    if local:
        bases.append(Path(local)/'DIERS RefHub'/'pdf-export-temp')
    bases.append(Path(tempfile.gettempdir())/'DIERS RefHub'/'pdf-export-temp')
    errors=[]
    for base in bases:
        try:
            base.mkdir(parents=True,exist_ok=True)
            # Check write access, rather than just directory existence.
            with tempfile.TemporaryFile(dir=str(base)): pass
            return base
        except OSError as exc:
            errors.append(f'{base}: {exc}')
    raise WordExportError('Kein beschreibbarer PDF-Arbeitsordner: '+'; '.join(errors))

def _log(stage,exc,root):
    detail=f'[PDF-Konvertierung] Schritt={stage}; Fehler={type(exc).__name__}: {exc}; Arbeitsverzeichnis={root}\n{traceback.format_exc()}\n'
    print(detail,flush=True)
    try:
        (APP_DIR/'pdf_export_diagnose.log').write_text(detail,encoding='utf-8')
    except OSError:
        pass

def make_pdf(docx_bytes):
    stage='Arbeitsordner erstellen'
    root=None
    outcome=None
    try:
        base=_temp_base()
        root=Path(tempfile.mkdtemp(prefix='job_',dir=str(base))).resolve()
        stage='DOCX-Zwischendatei schreiben'
        src=root/'RefHub.docx';dest=root/'RefHub.pdf'
        src.write_bytes(docx_bytes)
        if not src.is_file() or not root.is_dir():
            raise WordExportError('Arbeitsordner oder DOCX-Datei existiert nicht')
        if _is_windows():
            stage='PowerShell-Konverter vorbereiten'
            converter=(APP_DIR/'refhub_word_to_pdf.ps1').resolve()
            if not converter.is_file(): raise WordExportError('Word-PDF-Konverter fehlt: '+str(converter))
            cmd=['powershell.exe','-STA','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',str(converter),'-Docx',str(src),'-Pdf',str(dest)]
        else:
            exe=shutil.which('libreoffice') or shutil.which('soffice')
            if not exe: raise WordExportError('PDF-Ausgabe benötigt Microsoft Word (Windows) oder LibreOffice')
            cmd=[exe,'-env:UserInstallation=file://'+str(root/'lo-profile'),'--headless','--convert-to','pdf','--outdir',str(root),str(src)]
        stage='PDF-Konverterprozess starten'
        try:
            result=subprocess.run(cmd,capture_output=True,text=True,timeout=100,cwd=str(root))
        except subprocess.TimeoutExpired as exc:
            raise WordExportError('PDF-Konvertierung hat das Zeitlimit überschritten') from exc
        stage='Konverterausgabe prüfen'
        if result.returncode != 0:
            detail=(result.stderr or result.stdout or 'Keine Details')[-1000:]
            raise WordExportError(f'Word-PDF-Konvertierung (Exit {result.returncode}): {detail}')
        if not dest.is_file():
            raise WordExportError('Der Konverter hat keine PDF erzeugt. '+(result.stderr or result.stdout or '')[-500:])
        stage='PDF-Ergebnis vollständig einlesen'
        outcome=dest.read_bytes()
        if not outcome.startswith(b'%PDF-') or len(outcome)<1000:
            raise WordExportError('Konverter lieferte keine gültige PDF-Datei')
        return outcome
    except Exception as exc:
        _log(stage,exc,root or APP_DIR)
        if isinstance(exc,WordExportError):
            raise WordExportError(f'PDF-Konvertierung [{stage}]: {exc}') from exc
        raise WordExportError(f'PDF-Konvertierung [{stage}]: {type(exc).__name__}: {exc}') from exc
    finally:
        # Cleanup may fail due to Windows COM/AV/file locks. Never turn a
        # successful PDF conversion into an error because of cleanup.
        if root is not None:
            try:
                shutil.rmtree(root)
            except OSError as exc:
                print(f'[PDF-Aufräumen] {exc} (Export bleibt gültig)',flush=True)
