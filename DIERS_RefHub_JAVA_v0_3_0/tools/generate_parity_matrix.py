import csv
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE_REGISTER = ROOT / "references" / "ANFORDERUNGSREGISTER.csv"
OUTPUT = ROOT / "PARITAETSMATRIX.csv"

ORIGINAL_CODE = {
    "REF": "original-v0.17.4/DIERS_RefHub_v0_16_6.html; original-v0.17.4/refhub_local.py",
    "GRP": "original-v0.17.4/DIERS_RefHub_v0_16_6.html; original-v0.17.4/refhub_local.py",
    "IMP": "original-v0.17.4/DIERS_RefHub_v0_16_6.html; original-v0.17.4/refhub_local.py",
    "RES": "original-v0.17.4/DIERS_RefHub_v0_16_6.html; original-v0.17.4/refhub_local.py",
    "FTX": "original-v0.17.4/DIERS_RefHub_v0_16_6.html; original-v0.17.4/refhub_local.py",
    "EXP": "original-v0.17.4/DIERS_RefHub_v0_16_6.html; refhub_word_export.py; refhub_pdf_export.py; refhub_word_format.py",
    "EVA": "original-v0.17.4/DIERS_RefHub_v0_16_6.html; refhub_clinical.py; refhub_clinical_reporting.py",
    "WORD": "original-v0.17.4/Word_Integration/Addin/RefHubAddin.cs; refhub_word_live.py; refhub_csl.py; refhub_team_word.py",
    "COL": "original-v0.17.4/refhub_team.py; refhub_team_client.py; refhub_team_sync.py; refhub_team_assets.py",
    "UI": "original-v0.17.4/DIERS_RefHub_v0_16_6.html",
    "Q": "original-v0.17.4/refhub_local.py; original-v0.17.4/refhub_team.py; original-v0.17.4/tests/",
    "INST": "original-v0.17.4/Word_Integration/; original-v0.17.4/RefHub_starten.bat",
}

PARTIAL = {
    "REF-01": ("Teilweise", "assets/legacy-core.js; pwa-bootstrap.js::validateLibrary", "Browser-DOM; lokale CRUD/Persistenz noch nicht voll fachlich abgenommen"),
    "REF-02": ("Teilweise", "pwa-bootstrap.js::handleLibrary; tools/export_sqlite_v7.py", "Browser-IDB-Rundlauf; tests/test_migration_export.py"),
    "REF-03": ("Teilweise", "assets/legacy-core.js; pwa-bootstrap.js::state", "Private Bibliotheksdaten bleiben lokal; Teamnotizen nicht portiert"),
    "REF-04": ("Teilweise", "assets/legacy-core.js; pwa-bootstrap.js::validateLibrary", "Typisierte Vorlagen werden gespeichert; vollständige Filter-/Exportparität offen"),
    "REF-05": ("Teilweise", "pwa-bootstrap.js::validateLibrary; /api/library/merge", "Doppelte ID/Laufnummer wird mit HTTP 400 abgelehnt; Referenz-Merge bleibt offen"),
    "REF-06": ("Teilweise", "pwa-bootstrap.js::handlePdf; IndexedDB attachments store", "Synthetischer PDF-Anhang in Browser-Sicherung wiederhergestellt und geprüft; Viewer/Annotationen nicht abgenommen"),
    "GRP-01": ("Teilweise", "assets/legacy-core.js; pwa-bootstrap.js::handleLibrary", "Browser-DOM zeigt gespeicherte Gruppe und Referenzzuordnung"),
    "GRP-02": ("Teilweise", "pwa-bootstrap.js::validateSmartGroup; handleGroups(smart)", "Originaleditor-Create/Update erhält ID und erzeugt keine Duplikate; ungültiges Feld HTTP 400; doppelter Name HTTP 409; volle Suchparität offen"),
    "GRP-03": ("Teilweise", "pwa-bootstrap.js::validateCombinationGroup; handleGroups(combination)", "Create/Update ohne Duplikate; ungültige Operation/Quelle HTTP 400/409; doppelte Quelle HTTP 400; abhängige Löschung und ungültige Umbenennung HTTP 409"),
    "GRP-04": ("Teilweise", "assets/legacy-core.js; pwa-bootstrap.js::handleGroups", "Originaleditor beibehalten; Gruppen-CRUD geprüft; Mehrfach-/Drag-drop-Abnahme offen"),
    "GRP-05": ("Teilweise", "pwa-bootstrap.js::handleApi", "Lokaler API-Adapter sendet Bibliotheksdaten nicht an Server"),
    "IMP-04": ("Teilweise", "assets/legacy-core.js::rhExchangeParse/rhBibEntries/rhCslParse; assets/pwa-imports.js; pwa-bootstrap.js::handleLibrary", "RIS-Datei, BibTeX, NBIB, EndNote Tagged und CSL-JSON im Browser importiert; Dublettenprüfung und atomarer IndexedDB-Commit geprüft; EndNote-XML und PDF-Dateiimport nicht in diesem Lauf abgenommen"),
    "FTX-03": ("Teilweise", "pwa-bootstrap.js::handlePdf; tools/export_sqlite_v7.py", "Falsche PDF-Signatur wird abgelehnt; Quellenidentität nicht portiert"),
    "EXP-03": ("Teilweise", "assets/legacy-core.js::rhExchangeDownload/rhCslExportFile; pwa-bootstrap.js::exportBackup", "CSV/TSV/RIS/BibTeX/CSL-JSON und lokale Sicherung erzeugt; CSL-Rundlauf und interne-ID-Auslassung geprüft; DOCX/PDF bleiben serverabhängig und liefern 501"),
    "COL-01": ("Teilweise", "index.html; pwa-bootstrap.js; service-worker.js", "Nach Stoppen des statischen Origins aus Cache neu geladen; lokale Gruppe persistiert über Reload; Cache-Miss-Netzwerkprobe fehlgeschlagen"),
    "COL-05": ("Teilweise", "pwa-bootstrap.js::state, attachments", "Privatdaten sind lokal; Teamkontext noch nicht integriert"),
    "UI-01": ("Teilweise", "assets/legacy-core.js; index.html", "Originales Drei-Spalten-DOM; Export Studio, Recherche, Einstellungen und Bibliothek ohne JavaScript-Fehler geöffnet"),
    "UI-02": ("Teilweise", "assets/legacy-core.js::rhFilteredLibrary", "Originale Such-/Filterbedienung übernommen; Regression offen"),
    "UI-05": ("Teilweise", "assets/legacy-workflows.js; pwa-bootstrap.js::storageFacade", "Originale DE/EN-Umschaltung übernommen; vollständige Übersetzungsabnahme offen"),
    "UI-06": ("Teilweise", "pwa-bootstrap.js::updateStatus; service-worker.js", "Lokal-/Privatstatus im Offline-Neustart sichtbar; navigator.onLine=false-Indikator nicht geprüft; Team-Sync nicht portiert"),
    "Q-01": ("Teilweise", "assets/pwa-imports.js::commitImportedRecords; pwa-bootstrap.js::saveLibrary/importBackup; tools/export_sqlite_v7.py", "Importbatch atomar gespeichert; stale Revision HTTP 409 ohne optimistic Mutation; Sicherungsimport mit PDF-Prüfsumme geprüft"),
    "Q-08": ("Teilweise", "assets/legacy-core.js::rhCslExportOne/rhCslImportOne; pwa-bootstrap.js::exportBackup/importBackup; tools/export_sqlite_v7.py", "CSL-JSON erhält ORCID/Notizen/Zusatzfelder ohne lokale RefHub-ID; Backup-PDF mit SHA-256 roundtripped; falsche Prüfsumme ohne Datenänderung abgewiesen"),
}

V0_3_EVIDENCE = {"IMP-04", "EXP-03", "Q-01", "Q-08", "UI-01"}

NEW_PATHS = {
    "REF-01": "assets/legacy-core.js; pwa-bootstrap.js",
    "REF-02": "pwa-bootstrap.js; tools/export_sqlite_v7.py",
    "REF-03": "pwa-bootstrap.js; assets/legacy-core.js",
    "REF-04": "pwa-bootstrap.js; assets/legacy-core.js",
    "REF-05": "pwa-bootstrap.js::validateLibrary; /api/library/merge",
    "REF-06": "pwa-bootstrap.js::handlePdf; IndexedDB attachments",
    "GRP-01": "pwa-bootstrap.js::handleLibrary; assets/legacy-core.js",
    "GRP-02": "pwa-bootstrap.js::handleGroups",
    "GRP-03": "pwa-bootstrap.js::handleGroups",
    "GRP-04": "assets/legacy-core.js",
    "GRP-05": "pwa-bootstrap.js::handleApi",
    "IMP-04": "assets/legacy-core.js; assets/pwa-imports.js; pwa-bootstrap.js::handleLibrary",
    "FTX-03": "pwa-bootstrap.js::handlePdf; tools/export_sqlite_v7.py",
    "EXP-03": "assets/legacy-core.js; pwa-bootstrap.js::exportBackup",
    "COL-01": "index.html; pwa-bootstrap.js; service-worker.js",
    "COL-05": "pwa-bootstrap.js",
    "UI-01": "index.html; assets/legacy-core.js",
    "UI-02": "assets/legacy-core.js",
    "UI-05": "assets/legacy-workflows.js; pwa-bootstrap.js",
    "UI-06": "pwa-bootstrap.js; service-worker.js",
    "Q-01": "assets/pwa-imports.js; pwa-bootstrap.js; tools/export_sqlite_v7.py",
    "Q-08": "assets/legacy-core.js; pwa-bootstrap.js; tools/export_sqlite_v7.py",
}


def original_path(requirement_id):
    prefix = requirement_id.split("-", 1)[0]
    return ORIGINAL_CODE.get(prefix, "original-v0.17.4/ (code mapping not resolved)")


def generate():
    with SOURCE_REGISTER.open(encoding="utf-8-sig", newline="") as stream:
        rows = list(csv.DictReader(stream, delimiter=";"))
    if not rows:
        raise RuntimeError("Original requirement register is empty")
    fieldnames = list(rows[0])
    with OUTPUT.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=fieldnames, delimiter=";", lineterminator="\n")
        writer.writeheader()
        for row in rows:
            requirement_id = row["ID"]
            original = original_path(requirement_id)
            row["Original-Code/Status"] = (
                f"{original}; historischer Originalstatus ist aus Übergabe/Abnahmen zu entnehmen "
                "(kein neuer Testnachweis)"
            )
            status = PARTIAL.get(requirement_id)
            if status:
                row["Neuer Zweig Status"], row["Neuer Code"], row["Testnachweis"] = status
                report = ("TESTBERICHT_v0.3.0.md" if requirement_id in V0_3_EVIDENCE
                          else "TESTBERICHT_v0.2.0.md (Vorversion; nicht erneut ausgeführt)")
                row["Testnachweis"] += "; " + report
            else:
                row["Neuer Zweig Status"] = "Offen in v0.3.0"
                row["Neuer Code"] = "—"
                row["Testnachweis"] = "Nicht implementiert oder in diesem Stand nicht verifiziert"
            writer.writerow(row)
    print(f"Wrote {len(rows)} requirement rows to {OUTPUT}")


if __name__ == "__main__":
    generate()
