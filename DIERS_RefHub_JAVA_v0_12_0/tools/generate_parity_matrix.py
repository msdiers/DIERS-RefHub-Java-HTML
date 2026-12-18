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

V0_4_PARTIAL = {
    "RES-01": ("Teilweise", "assets/legacy-core.js::rhResearchSearch; pwa-bootstrap.js::handleResearch", "Research Hub retained; official provider APIs verified; import remains single-record and UI acceptance is incomplete"),
    "RES-02": ("Teilweise", "pwa-bootstrap.js::handleResearch", "One normalized result each from PubMed, Europe PMC and OpenAlex; no outage/rate-limit simulation"),
    "RES-03": ("Teilweise", "assets/legacy-core.js::researchOpen; assets/legacy-core.js::rhScholarPanel", "Scholar and ResearchGate remain browser-based; no scraping; prior BibTeX import support retained"),
    "RES-04": ("Teilweise", "pwa-bootstrap.js::handleResearch", "Search terms passed unchanged to provider APIs; advanced syntax behavior remains provider-dependent"),
    "RES-05": ("Teilweise", "pwa-bootstrap.js::normalizeEuropeResult/normalizeOpenAlex; assets/legacy-core.js::rhResearchImport", "Normalized result shape verified; single-item import retained; batch selection and group-targeted import remain open"),
    "RES-06": ("Teilweise", "assets/legacy-workflows.js::rhCaptureResearchHistory; pwa-bootstrap.js::handleWorkspace", "Zero-result search completes and the local run log survives page reload; filters and rerun not exhaustively tested"),
    "RES-07": ("Teilweise", "pwa-bootstrap.js::upstreamJson", "Timeout, rate-limit and provider failures return explicit errors; failure scenarios not simulated"),
    "FTX-01": ("Teilweise", "pwa-bootstrap.js::handleFulltextDiscovery", "DOI-based OpenAlex/Crossref leads tested; PMID/title search and other providers remain open"),
    "FTX-02": ("Teilweise", "pwa-bootstrap.js::handleFulltextDiscovery", "OpenAlex version/license metadata and Crossref access warning exposed; rights are not verified"),
    "FTX-03": ("Teilweise", "pwa-bootstrap.js::handlePdf; assets/legacy-core.js::rhFulltextAttachDownloaded", "Manual PDF signature check retained; automated source identity check and download preview are not ported"),
    "FTX-04": ("Teilweise", "assets/legacy-core.js::rhFulltextBatchRun; pwa-bootstrap.js::handleFulltextDiscovery", "Per-reference batch status retained; 50-reference batch not tested"),
    "FTX-05": ("Teilweise", "assets/legacy-core.js::rhFulltextBatchRun", "Existing no-DOI/found/no-source/error statuses retained; no PDF acquisition state"),
    "FTX-06": ("Teilweise", "assets/legacy-core.js::rhUploadPdf; pwa-bootstrap.js::handlePdf", "Repeated search available; duplicate PDF content detection not implemented"),
    "FTX-07": ("Teilweise", "assets/legacy-core.js::rhFulltextOpenPdfBrowser/rhFulltextAttachDownloaded", "Browser publisher links and manual PDF attachment retained; no credential handling or paywall bypass"),
    "FTX-08": ("Teilweise", "pwa-bootstrap.js::handleFulltextDiscovery", "Candidate URLs/source/version/license are returned; provenance is not persisted across reloads"),
    "EVA-01": ("Teilweise", "pwa-bootstrap.js::handleEvaluation; assets/legacy-workflows.js::rhEvalSchemaEditor", "Typed local schema creation and validation verified in browser"),
    "EVA-02": ("Teilweise", "pwa-bootstrap.js::clinicalFields/clinicalValue; assets/legacy-workflows.js::rhEvalFiltered", "Manual schema fields and typed-value validation verified; exhaustive field-filter/export acceptance remains open"),
    "EVA-03": ("Teilweise", "pwa-bootstrap.js::handleEvaluation", "Two independent evaluations persist across reload; consensus changes retain local history; deletion audit verified"),
    "EVA-04": ("Teilweise", "assets/legacy-workflows.js::rhEvalMarkup; pwa-bootstrap.js::clinicalReport", "UI identifies manual appraisals; report labels counts descriptive, with no automatic evidence inference"),
    "UI-03": ("Teilweise", "pwa-bootstrap.js::handleFulltextDiscovery; assets/legacy-core.js::rhFulltextShow", "Legal source links are shown; local PDF text indexing/OCR remain unimplemented"),
}
V0_4_EVIDENCE = set(V0_4_PARTIAL)

V0_5_PARTIAL = {
    "COL-01": ("Teilweise", "index.html; pwa-bootstrap.js; service-worker.js",
               "Local-first library retained; team API is excluded from Service Worker cache; full offline acceptance remains open"),
    "COL-02": ("Teilweise", "team_server.py::make_pwa_server; /v1/health",
               "Loopback HTTP and TLS-required non-loopback configuration tested; enterprise network deployment not tested"),
    "COL-03": ("Teilweise", "team_server.py::PwaTeamStore; pwa-bootstrap.js::teamEnqueue",
               "Collection membership is explicit and server-side; synthetic collection/API ACL tested; complete private-reference share flow not fully accepted"),
    "COL-04": ("Teilweise", "team_server.py::PwaTeamStore; tests/test_team_server.py",
               "Owner/editor/reader ACL paths tested; reader write denied; production identity integration remains open"),
    "COL-05": ("Teilweise", "team_server.py::PwaTeamStore.put_ref; pwa-bootstrap.js::teamPublicRecord",
               "Only allowlisted bibliographic fields reach team API; private fields rejected; clinical data and PDFs are not shared"),
    "COL-06": ("Teilweise", "team_server.py::PwaTeamStore.put_ref",
               "Concurrent revisions use expected-revision checks; distinct concurrent client workloads not stress-tested"),
    "COL-07": ("Teilweise", "pwa-bootstrap.js::teamSync; IndexedDB team outbox",
               "Snapshot/outbox and reconnect flow implemented; browser offline/reconnect acceptance remains open"),
    "COL-08": ("Teilweise", "team_server.py::PwaTeamStore.put_ref; pwa-bootstrap.js::teamResolveConflict",
               "Revision conflict returns HTTP 409 and conflict choices are implemented; full two-client browser conflict scenario not run"),
    "COL-09": ("Teilweise", "team_server.py::PwaTeamStore.reference_history; tests/test_team_server.py",
               "Actor/time/changed fields are returned and tested; historical restore is not implemented"),
    "COL-10": ("Teilweise", "team_server.py::PwaTeamStore.revoke_user; pwa-bootstrap.js::teamPurgeUser",
               "Server token and membership revocation tested; remote deletion of disconnected copies is impossible and local purge E2E remains open"),
    "Q-01": ("Teilweise", "tests/test_team_server.py; team_server.py::backup_database",
             "Revision checks, idempotent retry, conflict and SQLite backup-integrity/restore tests pass; crash and network fault injection remain open"),
    "Q-02": ("Teilweise", "team_server.py::auth; team_server.py::make_pwa_server; service-worker.js",
             "API authentication/ACL and TLS requirement for non-loopback tested; AD, managed credentials and production TLS deployment are not verified"),
    "Q-03": ("Teilweise", "team_server.py::backup_database; tests/test_team_server.py",
             "Consistent SQLite backup, integrity check and restore tested; scheduled operations and attachment storage are not implemented"),
    "Q-05": ("Teilweise", "team_server.py::PwaTeamStore.reference_history; tests/test_team_server.py",
             "Shared-reference actor/time/field audit tested; complete system audit coverage remains open"),
    "UI-06": ("Teilweise", "pwa-bootstrap.js::teamStatusText; service-worker.js",
              "Online/outbox/conflict status implemented; stale API-cache regression fixed and browser collection refresh verified"),
}
V0_5_EVIDENCE = set(V0_5_PARTIAL)

V0_6_PARTIAL = {
    "REF-06": ("Teilweise", "pwa-bootstrap.js::exportSelectedPdfs; build_pwa.py",
               "Browser E2E: three synthetic PDFs from two selected references; duplicate names disambiguated; missing/unselected references omitted; ZIP records and CRC32 verified; library revision unchanged"),
    "EXP-03": ("Teilweise", "pwa-bootstrap.js::storedZipBlob; assets/legacy-core.js",
               "Selected-reference PDF attachments are exported as a ZIP; bibliography export formats remain unchanged"),
}
V0_6_EVIDENCE = set(V0_6_PARTIAL)

V0_7_PARTIAL = {
    "COL-03": ("Teilweise", "pwa-bootstrap.js::teamEnqueue; tests/test_team_server.py",
               "Browser-E2E: private Referenz wird separat explizit geteilt; Teammitglieder sehen sie erst nach Einladung; vollständige Offline-/Reconnect-Abnahme offen"),
    "COL-04": ("Teilweise", "team_server.py::PwaTeamStore.handle_pdf_asset; pwa-bootstrap.js::teamRenderContent; tests/test_team_server.py",
               "Browser-E2E: Leser kann Team-PDF herunterladen, aber UI bietet weder Upload noch Entfernen; API weist Leser-Schreibzugriff mit HTTP 403 ab; Unternehmensidentität offen"),
    "COL-05": ("Teilweise", "pwa-bootstrap.js::teamSharePrivatePdf; team_server.py::PwaTeamStore.handle_pdf_asset",
               "Browser-E2E: Referenzfreigabe überträgt kein PDF; separate Bestätigung teilt nur den gewählten Anhang; Entfernen der Teamkopie lässt das lokale Original bestehen"),
    "COL-11": ("Teilweise", "team_server.py::PwaTeamStore.handle_pdf_asset; tests/test_team_server.py",
               "PDF-Freigabe ist eine separate Aktion; nicht angemeldete und nicht zur Sammlung gehörende Konten erhalten keinen Dateiinhalt; Mitglieder erben Leserechte der Sammlung, separate ACL pro PDF ist nicht umgesetzt"),
    "Q-03": ("Teilweise", "team_server.py::backup_database; tests/test_team_server.py::test_server_backup_is_consistent_and_restorable",
             "Backup-Rundlauf enthält nun explizit auch team_assets samt PDF-Bytes; geplante Rotation, Restore-Betrieb und Produktions-Backup weiterhin offen"),
}
V0_7_EVIDENCE = set(V0_7_PARTIAL)

V0_8_PARTIAL = {
    "COL-04": ("Teilweise", "team_server.py::PwaTeamStore.handle_pdf_asset; pwa-bootstrap.js::teamSetPdfReaderAccess; tests/test_team_server.py",
               "Browser-E2E: Owner gewährt/entzieht Leserzugriff je PDF; Leser-UI aktualisiert nach Sync; API prüft direkte Abrufe und weist gesperrte Leser ab; produktive Identitätsintegration offen"),
    "COL-11": ("Teilweise", "team_server.py::PwaTeamStore.handle_pdf_asset; tests/test_team_server.py",
               "ACL pro PDF wird bei Auflistung und direktem Dateiabruf geprüft; Leser ohne Freigabe erhalten keinen Dateiinhalt; fehlender ACL-Datensatz bleibt für v0.7-Kompatibilität zugänglich"),
    "Q-03": ("Teilweise", "team_server.py::backup_database; tests/test_team_server.py",
             "Backup-Test prüft PDF-Bytes und Leser-ACL nach Wiederherstellung; geplante Rotation, Restore-Betrieb und Produktions-Backup weiterhin offen"),
}
V0_8_EVIDENCE = set(V0_8_PARTIAL)

V0_9_PARTIAL = {
    "IMP-01": ("Teilweise", "assets/legacy-core.js::fetchDoi; pwa-bootstrap.js::handleDoiMetadata",
               "Browser-E2E: gültige DOI und doi.org-Link lösen Crossref/OpenAlex ab; Vorschau bleibt bis zur Nutzerbestätigung unspeichert; ungültige DOI und Quellenfehler werden angezeigt"),
    "IMP-02": ("Teilweise", "assets/legacy-core.js::fetchDoi/rhDoiPreview; pwa-bootstrap.js::handleDoiMetadata",
               "Browser-E2E: Crossref/OpenAlex-Metadaten werden verglichen, fehlende Felder ergänzt und Konflikte feldweise auswählbar angezeigt; vollständige Quellenabdeckung offen"),
    "Q-06": ("Teilweise", "pwa-bootstrap.js::handleDoiMetadata/upstreamJson; STARTANLEITUNG.md",
             "DOI-Lookup verwendet offizielle Crossref-/OpenAlex-APIs; keine Bibliotheksfelder, kein Scraping; Antwortgröße/Timeout/Rate-Limit-Fehler begrenzt und sichtbar; organisatorische Nutzungsfreigabe bleibt erforderlich"),
}
V0_9_EVIDENCE = set(V0_9_PARTIAL)

V0_10_PARTIAL = {
    "EXP-03": ("Teilweise", "assets/legacy-core.js::rhExportDownloadDocument; pwa-bootstrap.js::handleApi; team_server.py::PwaTeamHandler.do_POST",
               "Browser-E2E: DOCX wird aus der Vorschau erzeugt; PDF-Route/MIME mit Konverterstub geprüft; echte Office-/LibreOffice-Konvertierung noch abzunehmen"),
    "EXP-04": ("Teilweise", "team_server.py::PwaTeamHandler._word_template_path/_import_word_template; original-v0.17.4/ExportTemplate.dotx",
               "Standard-DOTX und Import/Liste einer eigenen DOTX geprüft; Größen-/OOXML-Grenzen sind implementiert; Kundenvorlagen noch abzunehmen"),
    "EXP-06": ("Teilweise", "original-v0.17.4/refhub_word_export.py::make_docx; tests/test_team_server.py::test_local_docx_export_and_dotx_template_import",
               "Eigene Vorlage ersetzt nur die REFHUB_REFERENCES-Einfügemarke; anderer Dokumenttext bleibt erhalten; reale Kundenvorlagen noch abzunehmen"),
    "EXP-11": ("Teilweise", "team_server.py::PwaTeamHandler._send_word_document; original-v0.17.4/refhub_word_export.py::make_docx",
               "Export liefert neue DOCX-/PDF-Downloads und verändert die Vorlage nicht; Dateiintegrität über reale Word-Versionen noch abzunehmen"),
}
V0_10_EVIDENCE = set(V0_10_PARTIAL)

V0_11_PARTIAL = {
    "EXP-01": ("Teilweise", "assets/legacy-core.js::rhFilteredLibrary/rhExportScopeControls/selectedExportRefs; build_pwa.py",
               "Browser-E2E: aktuelle Such- und Gruppenansicht wird als Referenz-ID-Menge übernommen; leere Trefferliste bleibt leer; Smart-/Combination-Views nutzen denselben Filterpfad, umfassende Abnahme bleibt offen"),
}
V0_11_EVIDENCE = set(V0_11_PARTIAL)

V0_12_PARTIAL = {
    "EXP-07": ("Teilweise", "assets/legacy-workflows.js::rhCreateExportProfile/rhProfileViewIncludes/rhRunExportProfile; build_pwa.py::rhExportViewContext",
               "Browser-E2E: Exportprofil speichert Such-, Gruppen- und Filterkontext als dynamische Kriterien; geänderte Gruppenmitgliedschaft wird beim erneuten Export berücksichtigt; vollständige Abnahme aller Ausgabekombinationen bleibt offen"),
}
V0_12_EVIDENCE = set(V0_12_PARTIAL)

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
    "EXP-01": "assets/legacy-core.js::rhFilteredLibrary/rhExportScopeControls/selectedExportRefs; build_pwa.py",
    "EXP-07": "assets/legacy-workflows.js::rhCreateExportProfile/rhProfileViewIncludes/rhRunExportProfile; build_pwa.py::rhExportViewContext",
    "EXP-03": "assets/legacy-core.js; pwa-bootstrap.js::exportBackup; team_server.py::PwaTeamHandler.do_POST",
    "EXP-04": "team_server.py::PwaTeamHandler._word_template_path/_import_word_template; original-v0.17.4/ExportTemplate.dotx",
    "EXP-06": "original-v0.17.4/refhub_word_export.py::make_docx",
    "EXP-11": "team_server.py::PwaTeamHandler._send_word_document",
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
            status = (V0_12_PARTIAL.get(requirement_id) or V0_11_PARTIAL.get(requirement_id)
                      or V0_10_PARTIAL.get(requirement_id)
                      or V0_9_PARTIAL.get(requirement_id)
                      or V0_8_PARTIAL.get(requirement_id)
                      or V0_7_PARTIAL.get(requirement_id)
                      or V0_6_PARTIAL.get(requirement_id)
                      or V0_5_PARTIAL.get(requirement_id)
                      or V0_4_PARTIAL.get(requirement_id)
                      or PARTIAL.get(requirement_id))
            if status:
                row["Neuer Zweig Status"], row["Neuer Code"], row["Testnachweis"] = status
                if requirement_id in V0_12_EVIDENCE:
                    report = "TESTBERICHT_v0.12.0.md"
                elif requirement_id in V0_11_EVIDENCE:
                    report = "TESTBERICHT_v0.11.0.md"
                elif requirement_id in V0_10_EVIDENCE:
                    report = "TESTBERICHT_v0.10.0.md"
                elif requirement_id in V0_9_EVIDENCE:
                    report = "TESTBERICHT_v0.9.0.md"
                elif requirement_id in V0_8_EVIDENCE:
                    report = "TESTBERICHT_v0.8.0.md"
                elif requirement_id in V0_7_EVIDENCE:
                    report = "TESTBERICHT_v0.7.0.md"
                elif requirement_id in V0_6_EVIDENCE:
                    report = "TESTBERICHT_v0.6.0.md"
                elif requirement_id in V0_5_EVIDENCE:
                    report = "TESTBERICHT_v0.5.0.md"
                elif requirement_id in V0_4_EVIDENCE:
                    report = "TESTBERICHT_v0.4.0.md"
                elif requirement_id in V0_3_EVIDENCE:
                    report = "TESTBERICHT_v0.3.0.md"
                else:
                    report = "TESTBERICHT_v0.2.0.md (Vorversion; nicht erneut ausgeführt)"
                row["Testnachweis"] += "; " + report
            else:
                row["Neuer Zweig Status"] = "Offen in v0.12.0"
                row["Neuer Code"] = "—"
                row["Testnachweis"] = "Nicht implementiert oder in diesem Stand nicht verifiziert"
            writer.writerow(row)
    print(f"Wrote {len(rows)} requirement rows to {OUTPUT}")


if __name__ == "__main__":
    generate()
