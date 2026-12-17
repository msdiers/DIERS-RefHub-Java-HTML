# DIERS RefHub v0.15.9 – Abschluss-Testbericht / EVA-Abgleich

## Ausgangslage und abgegrenzter Änderungsumfang

Basis: vollständig bereitgestelltes Testrelease **v0.15.8**. Die Windows-Abnahme der fünf neuen Register und des Detail-CSV-Exports wurde am 07.12.2026 durch den Anwender bestätigt. Dabei wurde ein UI-Fehler im Pop-up **„Projektbezogene Bewertungsauswertung“** festgestellt: Bei umfangreichen Berichten ragte der Dialog unten aus dem Fenster, wodurch Exportaktionen schwer erreichbar waren.

**v0.15.9 korrigiert ausschließlich dieses Dialoglayout und aktualisiert konsistent die Versionsnummer.** SQLite-Schema bleibt **7**; es gibt keine neue Datenbankmigration und keine neuen klinischen Bewertungsregeln.

## Tatsächlich ausgeführte Tests

| Test | Ergebnis | Umfang |
|---|---|---|
| `python -W ignore::ResourceWarning -m unittest discover -s tests -q` | **212/212 bestanden** | Gesamte Python-Testsuite in 34,956 s; finale Meldung `Ran 212 tests` / `OK` in `python_full_0159.log` |
| Alle `tests/*.js` über Node.js | **67/67 Skripte bestanden** | Gesamtregression einschließlich neuem Layouttest und angepasstem Projektberichts-Testdouble |
| Neues `test_clinical_report_dialog_0159.js` | **Bestanden** | Testbericht mit 80 Gruppen; Dialog-Klassen, getrennte Scrollbereiche und alle drei Exportaktionen vorhanden |
| Chromium-Layout in isolierter HTML-Fixture | **3/3 bestanden** | Viewports 1280×800, 920×600 und 520×420; 90 Tabellenzeilen; Modal- und Aktionsunterkante jeweils innerhalb Viewport; Tabelle vertikal scrollbar |
| Python-/JavaScript-Syntax | **Bestanden** | `py_compile` der Kernmodule und JS-Syntaxprüfung |
| ZIP-Integrität | **siehe finale Paketprüfung** | ZIP wird vor Auslieferung mit `ZipFile.testzip()` überprüft |

**Testgrenzen:** Der Chromium-Bedientest nutzte `page.set_content` mit einer isolierten Berichtsvorschau, weil `file://` in dieser Umgebung administrativ blockiert ist. Die echte Windows-Oberfläche mit realen, umfangreichen Benutzerdaten muss deshalb abschließend auf dem Anwender-PC sichtbar geprüft werden. Der Report-API-Ablauf ist von der unveränderten Python-Gesamtregression abgedeckt.

## Fachlicher Soll-Ist-Abgleich EVA-01 bis EVA-04

| MUSS-Anforderung | Stand | Nachweis/Abnahme |
|---|---|---|
| EVA-01 – Eigene Bewertungsschemata, Wiederverwendung | **Erfüllt im Milestone-Umfang** | Schemaeditor, Feldtypen, Archivierung/Reaktivierung und ältere Windows-Abnahmen v0.15.1–0.15.5 |
| EVA-02 – Klinische Bewertungsfelder, Filter, exportierbare Angaben | **Erfüllt im Milestone-Umfang** | Zahlen- und Feldfilter v0.15.4, Detail-CSV v0.15.8, Anwender-CSV-Prüfung v0.15.8 |
| EVA-03 – Unabhängige Bewertungen einer Publikation | **Erfüllt im Milestone-Umfang** | Mehrfachbewertungen, projektbezogene Zuordnung und Vergleich, Windows-Abnahmen v0.15.0 / v0.15.6 |
| EVA-04 – Keine automatisch abgeleiteten Evidenzurteile | **Erfüllt im Milestone-Umfang** | Manuelle Bewertungen; keine automatischen Evidenzschlüsse aus bibliografischen Metadaten |

Der **Milestone 0.15** ist **technisch abschlussfähig**. Die formale Schlussabnahme der v0.15.9-Darstellung steht noch aus. Teamserver, Word-Add-in und Windows-Installer sind nicht Bestandteil dieses klinischen Bewertungs-Milestones.

## Letzter Windows-Abnahmepunkt

1. `RefHub_starten.bat` aus dem Testrelease starten. Vorher lokale SQLite-Daten bei geschlossenem RefHub sichern.
2. Klinische Bewertung → Projekte oder Berichte & Export → **Projektübersicht und Bericht** öffnen. Möglichst ein Projekt mit mehreren Referenzen oder die Anzeige aller Projekte verwenden.
3. Fensterhöhe reduzieren (beispielsweise ca. 600 px) oder Browser-Zoom auf 125 % setzen: Der **gesamte Dialog** einschließlich seiner Exportaktionen muss innerhalb der sichtbaren Bildschirmhöhe bleiben.
4. In der großen Tabelle **vertikal** und bei Bedarf **horizontal scrollen**; Überschriften und Schaltflächen bleiben erreichbar. `Schließen` muss jederzeit funktionieren.
5. Optional je einen HTML- und Detail-CSV-Export starten: Dateien werden wie bisher erzeugt.

**Benötigte Zusatzdateien:** Nichts. Bisherige Tests aus 0.15.0–0.15.8 müssen nicht wiederholt werden. Bei erfolgreicher Windows-Sichtprüfung kann der 0.15-Milestone formal abgeschlossen werden.
