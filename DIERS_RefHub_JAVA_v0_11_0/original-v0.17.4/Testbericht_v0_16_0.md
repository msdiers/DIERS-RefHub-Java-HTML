# DIERS RefHub v0.16.0 – Testbericht

**Datum:** 07.12.2026 · **Basis:** eingefrorenes `DIERS_RefHub_v0_15_9_Testrelease.zip`. **Status:** Word-Integrationskandidat, noch keine fachliche Word-Abnahme; kein vollständiges Word-Add-in/CSL-Milestone.

## Tatsächlich ausgeführte Prüfungen

| Prüfung | Ergebnis | Umfang / Aussage |
|---|---|---|
| Übergabepaket / SHA-256 | **10/10 OK** | Alle Dateien gegen das beigefügte Prüfsummenmanifest geprüft, einschließlich Original-Lastenheft, 0.15.9-Quell-ZIP und DOTX. |
| Word-Kernlogik (`test_word_live_0160.py`) | **8/8 bestanden** | Leere Dokumente, doppelte Zitation, Entfernen, numerische Reihenfolge, Autor-Jahr-Sortierung, Stilwechsel, geänderte Quellen, ungültige IDs, fehlende Quellen, Suchfilter und HTTP-Integration. |
| Live-HTTP-API innerhalb neuer Tests | **bestanden** | Testserver mit synthetischer SQLite-Bibliothek, `GET /api/word/live/references`, `POST /api/word/live/render`, 400 bei falschen Anfragen, 403 bei fremder Origin. |
| Vorhandene JavaScript-Testskripte | **67/67 bestanden** | Alle mit Node einzeln neu ausgeführt; sie prüfen überwiegend die eingefrorene HTML-Version 0.15.9. |
| Neuer JS-Strukturtest `test_word_bridge_0160.js` | **1/1 bestanden** | Neue HTML-Datei, Health-Versionsabgleich, vorhandene UI-Funktionen und COM-/API-Bridge strukturell geprüft. **Kein** PowerShell-Laufzeittest. |
| Python-Regressionsmodul `test_regression.py` | **16/16 bestanden** | Nach notwendiger Anpassung an Version/Dateiname 0.16.0. |
| Python `test_pdf_preview_v0125.py` | **7/7 bestanden** | Enthält an neues 0.16.0-HTML angepasstes UI-Prüfkriterium. |
| Python `test_europepmc.py` | **7/7 bestanden** | Nach Versionserwartungsanpassung. |
| Python `test_clinical_http_0150.py` | **1/1 bestanden** | HTTP-Health-Version auf 0.16.0 aktualisiert. |
| Python `test_combination_groups.py` | **7/7 bestanden** | Nach Versionserwartungsanpassung. |
| Python-Kompilierung | **bestanden** | `refhub_local.py`, `refhub_word_live.py`, Word-Export und Clinical-Module. |

Die Python-Gesamtsuite wurde **angestoßen**, hat aber innerhalb des verfügbaren Ausführungsfensters nicht abgeschlossen. Ein zweiter, modulweiser Versuch wurde ebenfalls zeitlich begrenzt und lieferte keinen vollständigen Gesamtnachweis. **Daher wird ausdrücklich kein „vollständiger Python-Regressionslauf bestanden“ behauptet.** Die historischen 212/212 Python-Tests von 0.15.9 sind kein neuer Nachweis für 0.16.0. Die oben einzeln ausgewiesenen Module bestanden nach dokumentierten Versionsanpassungen. Tests mit externen Netzzugriffen sind nicht umfassend neu abgenommen.

## Grenzen

- **Microsoft Word und Windows-COM stehen in dieser Laufzeitumgebung nicht zur Verfügung.** Deshalb ist kein praktisches Einfügen/Update in echtem Microsoft Word bestätigt. Die PowerShell-Syntax und das COM-Verhalten sind ebenfalls nicht unter Windows ausgeführt worden. Die GUI-Anbindung bleibt ein unbestätigter POC.
- Kein Office-Ribbon-Add-in, keine automatische Aktualisierung bei Dokumentänderungen, keine CSL-Engine und keine `.csl`-Journalstile. Autor-Jahr und numerische Darstellung sind **nur Voransichten**.
- Reale Dokumente mit Kopien, entfernten/duplizierten Inhaltssteuerelementen, später veränderten Quelldaten, Word-Neustart, Stiländerungen und Firmengruppenrichtlinien benötigen Word-Tests.
- **Datenschutz:** Die Word-Endpunkte lesen die Referenzbibliothek, speichern keinerlei Zitationen in SQLite und benutzen 127.0.0.1. Die lokale API besitzt kein separates Word-Zugriffstoken; lokale Prozesse im selben Nutzerkontext können den Dienst erreichen. Vor einem verteilten Produkt ist eine stärkere lokale Zugriffssicherung erforderlich.
- Kein Datenbankschema-Upgrade (weiterhin `SCHEMA_VERSION = 7`), keine Migration der Nutzerbibliothek.

## Gezielte Windows-/Word-Abnahme

**Noch nicht durchführen, falls nur ein fachlich vollständiges CSL-Add-in zur Abnahme gewünscht wird.** Für eine frühe technische POC-Abnahme bitte zunächst eine **Dokumentkopie** verwenden und nach `Word_Integration/README_WORD_v0_16_0.md` testen: Quelle A, Quelle B, Quelle A nochmals einfügen, speichern und Word neu öffnen; Zitate entfernen und synchronisieren; Voransichtsstil wechseln; fehlende Referenz ohne Datenverlust. Ergebnis wird erst nach Rückmeldung als bestanden dokumentiert.

**Benötigte Zusatzdateien:** Nichts erforderlich. Die eigentliche private Bibliothek wurde weder verwendet noch verändert.
