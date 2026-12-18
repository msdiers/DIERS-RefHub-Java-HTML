# Architekturentscheidungen – PWA v0.3.0

## Ausgangsbasis

v0.3.0 ist eine eigenständige Kopie des v0.2.0-Arbeitsstands. Die Browseroberfläche wird weiterhin aus `original-v0.17.4/DIERS_RefHub_v0_16_6.html` generiert. Der vollständige v0.17.4-Quell-ZIP fehlt; 298 vorhandene Dateien sind manifestabgeglichen, 88 historische Testdateien fehlen.

## Importcommit in IndexedDB

- `assets/pwa-imports.js` lädt nach den beiden Original-UI-Modulen und ersetzt deren drei Commit-Handler für RIS/EndNote/NBIB, BibTeX und CSL-JSON.
- Ein Commit baut zunächst einen unveränderten Kandidatenbestand auf und sendet ihn mit `baseRevision` an `/api/library/save`.
- Vorhandene verzögerte UI-Speicherungen werden vor einem Import abgewartet. Fehlerhafte oder stale Commits ändern nicht die globale Referenzliste und melden den Fehler sichtbar.
- Die IDs und Laufnummern neuer Einträge werden beim Commit neu vergeben. Bibliografische Dubletten werden übersprungen; unsichere Ähnlichkeiten werden nicht automatisch zusammengeführt.
- Bei einem erfolgreichen atomaren Speichercommit aktualisiert der Browser seine lokale UI-Kopie und Statuszeile.

## Austausch und Datengrenzen

- RIS, EndNote Tagged, PubMed-NBIB, BibTeX und CSL-JSON werden lokal geparst. Die bestehende Größenbegrenzung der Originalparser bleibt aktiv.
- Automatische Crossref-/OpenAlex-Anreicherung im BibTeX-Import ist in dieser PWA deaktiviert, weil kein lokaler Backenddienst vorausgesetzt wird.
- CSV/TSV und RIS/BibTeX/CSL-JSON werden als Browserdownloads erzeugt; CSL-JSON überträgt vollständige unterstützte RefHub-Metadaten in `_refhub`, aber weder lokale IDs noch PDFs.
- Das Browserbackup bleibt der vollständige lokale Sicherungsweg. Bibliothek, Arbeitsbereich, lokale Einstellungen und PDF-Anhänge werden gemeinsam verarbeitet; PDFs müssen vor einem Commit Signatur und SHA-256-Prüfsumme bestehen.
- Service Worker cached auch `assets/pwa-imports.js`, jedoch keine API-Antworten. Die lokale API ist ein IndexedDB-Adapter und kein Python-Backend.

## Bewusste Grenzen

DOCX/PDF-Dokumentexport, Exportvorlagen und Dateisystem-Zielordner benötigen weiterhin nicht vorhandene Server-/Word-Funktionen. Team-/ACL-/Sync-, klinische und Recherchepfade werden durch diesen Release nicht aktiviert. Browserdaten sind nicht automatisch verschlüsselt; Browserprofil und Geräteschutz bleiben erforderlich.
