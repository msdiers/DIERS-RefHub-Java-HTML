# DIERS RefHub v0.14.19 – Technischer Testbericht und MUSS-Abgleich

Stand: 01.12.2026. Grundlage: tatsächlicher Quellcode aus v0.14.18 und **DIERS RefHub Lastenheft v1.0**. Der Benutzer hat für v0.14.17 die Tests Feldlistenexport, eigene DOTX und Full Text Finder bestanden; die Prüfung der EN-Oberfläche hat sichtbare Lücken ergeben. Diese Erfolge werden nicht als neue Tests ausgegeben.

## 1. Neue Funktionen

- **EXP-07 – Lokaler dauerhafter Zielordner pro Exportprofil:** „Zielordner wählen“ öffnet den nativen Betriebssystemdialog. Der ausgewählte Pfad wird in SQLite (`app_state`) anhand der Exportprofil-ID gespeichert.
- **EXP-07 – Direkte lokale Profilausführung:** Bei einem gespeicherten Ordner schreibt „Profil ausführen“ die aktuelle Gruppenauswahl als TXT, HTML, CSV, TSV, RIS, BibTeX, DOCX oder PDF direkt in das angegebene Verzeichnis. Bei Profilen ohne Ordner bleibt der bisherige Browserdownload erhalten.
- **Dateischutz:** RefHub überschreibt vorhandene Dateien nicht. Bei einer Namenskollision entsteht z. B. `Report (2).csv`. Fehler bei nicht existierendem Zielordner oder unpassendem Format werden zurückgemeldet.
- **Sicherheitsbegrenzung:** Keine Pfadübergabe aus der HTML-Oberfläche an die Schreibfunktion. Es wird nur ein durch den nativen Dateidialog autorisierter, in SQLite gespeicherter Ordner verwendet; Exportprofil und Dateiformat werden serverseitig kontrolliert, fremde Browser-Origins blockiert.
- **EN-Oberfläche:** Beschriftung der neuen Zielordnerfunktion ergänzt.
- Keine Änderung am SQLite-Schema (`user_version` bleibt 3), keine Migration bestehender Bibliografien notwendig.

## 2. Durchgeführte Tests

| Test | Ergebnis |
|---|---|
| `python -m unittest discover -s tests -p 'test_*.py' -q` | **186/186 bestanden** |
| Alle `tests/*.js` mittels Node.js | **56/56 Dateien erfolgreich** |
| Gesamtes HTML-JavaScript: `node --check` | **Bestanden** |
| Neu: SQLite-Persistenz für lokale Exportziele | **Bestanden** |
| Neu: Wiederholung des Exports ohne Überschreiben | **Bestanden** |
| Neu: falsches Profil / Dateiformat / leerer Export abweisen | **Bestanden** |
| Neu: Browserparameter können gewähltes Zielverzeichnis nicht ersetzen | **Bestanden** |
| Neu: gespeicherter Zielordner gelöscht → verständlicher Fehler | **Bestanden** |
| Neu: HTTP-Test für Auswahl eines Zielordners, Speicherung und RIS-Export | **Bestanden** (native Auswahlfunktion im Test simuliert) |
| Neu: fremder Origin wird am HTTP-Endpunkt abgewiesen | **Bestanden** |
| ZIP-Integrität | **Bestanden** |

**Testgrenzen:** Es wurde kein nativer Windows-Dialog auf einem echten Windows-PC durchgeführt. Der OS-Dialog ist in der HTTP-Integration durch einen kontrollierten Testpfad simuliert. Auch ein vollständiger Windows-E2E-Test für lokale DOCX/PDF-Profilausführung bleibt offen. Der absolute Zustand *aller* MUSS-Kriterien kann daraus nicht abgeleitet werden. Das Modell der lokalen Python-Anwendung ist weiterhin kein getesteter Windows-Installer.

## 3. Abnahme – nur für neue Funktion

1. RefHub beenden, Sicherung von `%LOCALAPPDATA%\DIERS RefHub` anlegen, neue Version starten.
2. Export Studio → ein vorhandenes Exportprofil (idealerweise CSV/RIS) auswählen.
3. **Zielordner wählen** → existierenden Windows-Ordner auswählen.
4. **Profil ausführen** → prüfen, ob Datei im gewählten Ordner liegt.
5. **Profil ausführen** erneut → prüfen, ob RefHub eine zweite Datei mit `(2)` erzeugt, ohne die erste zu verändern.
6. RefHub neu starten und das gleiche Profil erneut ausführen → der Zielordner soll erhalten sein.
7. Optional DOCX/PDF-Profil entsprechend testen. Ein eigener DOTX-Test wurde bereits in v0.14.17 als bestanden gemeldet; nur direkte Ordnerausgabe ist neu.

**Zusatzdateien:** Nichts erforderlich. Benötigt wird nur ein lokaler Testordner.

## 4. MUSS-Status und reale Blocker für den vollständigen Milestone

Die Quellcodeprüfung und bisherigen Prüfberichte zeigen die folgenden Zustände. **„Vormals geprüft“ ersetzt nicht die lückenlose aktuelle Gesamt-Abnahme.**

| Anforderungscluster | Status | Anmerkung |
|---|---|---|
| REF-01/02/04/05, GRP-01–04 | Vorwiegend implementiert, vielfach vormals geprüft | 12 Referenztypen, Metadaten, zentrale Felder, Dubletten, Gruppen |
| REF-03, GRP-05 | Teilweise | Teambezogene Anmerkungen und Freigabe hängen vom Teamserver ab |
| IMP-01/02/04 | Teilweise geprüft | DOI und Austauschformate implementiert; kombinierte Mehrfach-PDF-Fälle nicht vollständig Windows-abgenommen |
| RES-01–07 | Weitgehend implementiert, Abnahme unvollständig | Recherchedokumentation vorhanden, reale API-Fehlerfälle und externe Anbieter nicht vollständig reproduzierbar |
| FTX-01–05/07 | Teilweise geprüft | Full Text Finder vom Benutzer getestet; institutionelle Rechte und 50er-Batch-Szenarien nicht umfassend nachgewiesen |
| EXP-01–08/11 | Weitgehend implementiert; **EXP-07 ergänzt** | Zielordner nun in SQLite; nativer Windows-Test offen; Word- und PDF-Ausgabe mit eigenen DOTX bereits vom Benutzer bestanden |
| UI-01/02/04 | Vorwiegend vorhanden | Oberfläche/Filter/Bedienung, Testabdeckung nicht vollständig |
| UI-05 | **Nicht vollständig nachgewiesen** | Teilweise übersetzte Sonderdialoge/Fehlertexte bleiben möglich |
| COL-01, Q-07 | **Teilweise/offen** | Lokaler Python-Start vorhanden, fertiger Windows-Installer fehlt |
| Q-01/02/05/06/08 | Teilweise | Integritäts-/Negativtests vorhanden; vollständiger Sicherheits-/Portabilitäts- und Rechtetest offen |
| COL-02–11, UI-06, Q-03 | **Nicht Bestandteil der derzeitigen lokalen Implementierung** | Teamserver, Rollen, Synchronisation, Audit, Konfliktlösung, Serverbackup |
| EVA-01–04 | **Nicht implementiert** | Klinische Literaturbewertung folgt erst in nächstem Entwicklungsmeilenstein |

**Wesentliche Unterscheidung:** Das Original-Lastenheft verlangt **für die vollständig abgenommene erste Produktversion** *alle* MUSS-Kriterien, einschließlich EVA- und COL-Funktionen. Ein Abschluss des bisher abgegrenzten lokalen Bibliotheks-Milestones 0.14 wäre nur als **Teilmilestone** möglich. Eine vollständige MUSS-Abnahme des Gesamtprodukts kann aktuell nicht erklärt werden. Dieser Bericht erteilt keine solche Freigabe.
