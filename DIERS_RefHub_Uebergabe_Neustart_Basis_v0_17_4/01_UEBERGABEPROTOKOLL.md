# Projektstand DIERS RefHub – v0.17.4
## 1. Identität und Ziel
Wissenschaftliche Referenzverwaltung für klinische Anwender und interne Zusammenarbeit bei DIERS. EndNote-ähnliche Bibliothek mit Recherche, Volltextsuche, Publikationslisten auf Basis einer vorgegebenen Word-Vorlage, klinischer Literaturbewertung und dynamischen Word-Zitaten. Deutsch/Englisch, Deutsch Standard. Keine öffentliche Cloud als Voraussetzung; Teamdaten ausschließlich über Unternehmensserver bzw. autorisiertes VPN. Externe Recherche ist ein davon getrennter, bewusst initiierter Vorgang.

## 2. Freigabestand
| Meilenstein | Stand | Bewertung |
|---|---|---|
| Bibliothek / Recherche / Export | v0.14.20 | 01.12.2026 abgenommen |
| Klinische Literaturbewertung EVA-01–04 | v0.15.9 | 07.12.2026 abgenommen und eingefroren |
| Word-Integration | v0.16.6 | 07.12.2026 abgenommen und eingefroren |
| Interne Teamzusammenarbeit | v0.17.4 | Separater Pilot; keine Gesamtfreigabe |
| Neue browserbasierte Architektur | noch nicht begonnen | Auftrag dieses Pakets |

Die Hauptoberfläche im Release 0.17.4 ist weiterhin die eingefrorene v0.16.6. Teamfunktionen laufen separat als Tkinter-Pilot. Eine vollständige Integration in die Hauptoberfläche steht aus. Die ursprüngliche Versionslinie bleibt unverändert. Kein v0.17.5-Quellstand wird vorausgesetzt.

## 3. Tatsächlicher technischer Ausgangspunkt
- `RefHub_starten.bat` / `refhub_local.py`: lokale Python-HTTP-Anwendung, Standardport 8850; `DIERS_RefHub_v0_16_6.html` enthält die maßgebliche HTML/CSS/JS-Oberfläche. Historische HTML-Dateien nicht als aktive Vorlage verwenden.
- Private SQLite-Datenbank Schema 7, `RefHub_library.sqlite3`, `RefHub_PDFs`, `CitationStyles`, `%LOCALAPPDATA%\DIERS RefHub`, Override `REFHUB_DATA_DIR`. PDF-Verknüpfungen, Bibliotheks-UUID und Referenzidentitäten erhalten.
- `refhub_team.py`: Python-Teamserver, SQLite `team.sqlite3`, Schema 4, Tokenauthentifizierung, Sammlungs-ACL, Revisionen, Audit. Keine direkt über SMB gemeinsam geöffnete SQLite-Datei. Lokaler Pilotport 8890.
- `refhub_team_client.py`, `refhub_team_sync.py`, `refhub_team_assets.py`, `refhub_team_asset_ui.py`: separater Teamclient, Offline-Warteschlange, Konflikte, gezielte Freigaben, lokal identitätsgebundener Cache `RefHub_team_cache.sqlite3`, PDF-/CSL-Verwaltung. Aktuell Cache unverschlüsselt; Team-PDFs im Pilot auf 8 MiB begrenzt.
- `refhub_clinical.py`, `refhub_clinical_reporting.py`: klinische Schemata, Projekte, Bewertungen, Vergleiche, Konsens, Reports.
- `refhub_word_export.py`, `refhub_pdf_export.py`, `refhub_word_format.py`: Export. `refhub_csl.py`, `refhub_style_manager.py`, `refhub_word_live.py`: dynamische Zitationen, Pandoc/citeproc, Stilverwaltung. `Word_Integration/Addin/RefHubAddin.cs`: natives COM-Add-in. `refhub_team_word.py`: lokaler Adapter für eine autorisierte Team-Sammlung, nur online. Kein privater Fallback und keine Mischung privater/Team-Zitate im selben Dokument im Pilot.
- Vorhandene Startskripte und Anleitungen sind historische Entwickler-/Pilotbereitstellung, kein produktionsreifer Installer.

## 4. Historische automatisierte Qualitätssicherung (aus Original-Testbericht)
| Prüfung | Dokumentiertes Ergebnis |
|---|---:|
| Python-Module | 62/62 |
| Python-Einzeltests | 297/297 |
| JavaScript-Testskripte | 68/68 |
| Teamtests (in Python-Summe enthalten) | 39/39 |
| GUI-Szenarien unter Xvfb | 10/10 |

Quellen: `Testbericht_v0_17_4.md`, `Regression_v0_17_4.json`, `GUI_v0_17_4_Regression.log`, `GUI_v0_17_4_Zweiclient.log` im Originalarchiv. Historische Nachweise, nicht erneut ausgeführt und nicht als Nachweis der neuen Architektur zu werten. Word-HTTP-API und Pandoc wurden automatisiert geprüft; kein echter Windows-Word-Prozess in damaliger Linux-Regression.

## 5. Manuelle Windows-Pilotabnahme v0.17.4 (Nutzerbestätigungen im Entwicklungsdialog)
| Test | Ergebnis |
|---|---|
| Vorbereitung / DB-Migration | bestanden |
| A.1 Automatische Online-Aktualisierung | bestanden |
| A.2 Offline-Änderung und automatische Synchronisation nach Reconnect | bestanden |
| B.1 PDF-Freigabe | bestanden nach manueller pypdf-Installation |
| B.2 Reader-Zugriff / Schreibschutz | bestanden |
| B.3 Offline-PDF | bestanden |
| B.4 PDF-Entzug | bestanden |
| C.1 Gemeinsame CSL-Stile | bestanden |
| C.2.1 Word-Team-Anbindung | bestanden |
| C.2.2 Stilwechsel | bestanden |
| C.2.3 Aktualisierung geänderter Team-Metadaten in bestehendem Word-Dokument | NICHT bestanden |
| C.2.4 Trennung privater und gemeinsamer Word-Kontexte | bestanden |

11/12 Prüfpunkte einschließlich Vorbereitung. Kein vollständiger Meilensteinabschluss. Vorherige Windows-Tests zu Konflikten, Offline-Bearbeitung, Persistenz und Reconnect wurden ebenfalls bestätigt; historische Berichte beachten.

## 6. Offene Befunde und Grenzen
- TEAM-WORD-01: Teamtiteländerung in Client A erreicht Client B automatisch, vorhandenes Word-Dokument in B behält jedoch alten Titel selbst nach manuellem Aktualisieren. Ursache nicht abschließend belegt. Reproduktion mit echter Metadatenänderung, API-Antwort, Rendering und Dokumentaktualisierung prüfen. Kein Zwang zur Word-Aktivierung beim ändernden Client.
- INST-DEP-01: `No module named 'pypdf'` bei PDF-Freigabe; Installation über Python 3.11 behob Symptom. Verlässliche Dependency-Prüfung/Provisionierung erforderlich; nicht ohne Nachweis behaupten, dass Paketierungsfehler Ursache war.
- Team-UI nicht integriert, keine vollständige Produktfreigabe. Offline-Word-Rendering und gemischte private/Team-Dokumente fehlen im Pilot; als bestehende Grenzen behandeln, zusätzliche Funktionen anhand Lastenheft und Scope priorisieren.
- Cache-Schutz, Widerruf, große PDF-Dateien, Backup/Restore, Last, Sicherheitsprüfung, produktionsgeeigneter Serverbetrieb, TLS/IT und echtes Unternehmensnetz ausstehend. Kein garantierter Rückruf externer Kopien, kein sofortiger Widerruf bei getrenntem Client.
- Native Word-Integration hat weitere dokumentierte Grenzen (Fußnotenstile, dokumentübergreifendes Kopieren, COM-Rollback usw.). Siehe `Anforderungen/03_ABNAHME_0_16.md`.

## 7. Testumgebung zum Stichtag
Windows 11, Python 3.11, vorhandenes Word-Add-in/Pandoc. Synthetische Pilotdaten: `$env:USERPROFILE\RefHubPilot1731\team.sqlite3`, getrennte `ClientA`/`ClientB`, URL `http://127.0.0.1:8890`, CA leer für localhost. Startbefehle exakt in Pilotanleitung. Zugangstokens bleiben lokal. `Team-Test-174.docx` ist ein vorhandenes lokales Word-Testdokument, nicht Bestandteil des Pakets. Keine produktiven Daten verwenden; kein Bedarf an IT-Änderungen für den neuen Entwicklungsstart.

## 8. Historische Entscheidungen erhalten
REF-04: individuelle Felddefinitionen bibliotheksweit einheitlich; keine ungeordneten Custom Fields in formal einheitlicher bibliografischer Publikationsliste. Strukturierte Exporte und klinische Berichte dürfen sie enthalten. Word-Integration wurde nach dem Lastenheft ausdrücklich ergänzt und ist verbindlich, jedoch optional installierbar (INST-WORD-01, standardmäßig abgewählt). Ursprüngliches Lastenheft und spätere Scope-/Abnahmedokumente gemeinsam lesen.
