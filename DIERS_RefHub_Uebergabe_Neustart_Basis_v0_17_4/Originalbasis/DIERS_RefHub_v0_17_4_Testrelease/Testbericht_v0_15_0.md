# DIERS RefHub v0.15.0 – Testbericht

**Datum:** 01.12.2026  
**Basis:** v0.14.20, Bibliotheks-Milestone freigegeben  
**Status:** Entwicklungs-Testrelease, Windows-Abnahme offen

## Tatsächlich ausgeführte Tests

| Testblock | Ergebnis |
|---|---|
| Python-Unittest-Suite einschließlich 0.15-Tests | **194/194 erfolgreich** (`python -m unittest discover -s tests -p 'test_*.py' -q`) |
| JavaScript-Testskripte | **58/58 erfolgreich** (`node tests/test_*.js`, einzeln ausgeführt) |
| JavaScript-Syntaxprüfung | Beide eingebetteten Skripte mit `node --check` erfolgreich |
| Schema-Migration 3 → 4 | Erfolgreich, automatische geprüfte Vorher-Sicherung erzeugt, vorhandene Referenz erhalten |
| SQLite-Integritätsprüfung (`PRAGMA integrity_check`) | `ok` |
| Lokaler HTTP-Integrationstest | Gesundheitsstatus, Schema POST/GET, zwei Bewertungen POST/GET, Fehlerfälle 400, fremder Origin 403 erfolgreich |
| Isolierter Chromium-GUI-Test | Schema angelegt, neue Bewertung für Referenz gespeichert, Tabellenzeile angezeigt, keine JavaScript-Laufzeitfehler |
| Echter Browser-Zugriff auf lokalen HTTP-Dienst | **Nicht durchführbar** (`ERR_BLOCKED_BY_ADMINISTRATOR` in der Testumgebung) |
| Windows-Benutzerabnahme | **Noch offen** |

Die vorherigen 0.14-Regressionstests mit festen Dateinamen und Schema-Versionen wurden auf die neue Version angepasst. Die nachgewiesenen 194/58 Prüfungen gelten für diese aktualisierte Testbasis.

## Lastenheft v1.0 – Bewertung (EVA-01 bis EVA-04)

| Anforderung | Implementierung | Nachweis / Einschränkung |
|---|---|---|
| EVA-01: Benutzerdefinierte Bewertungsschemata | Implementiert | Schema speichern und wiederverwenden im Backend und isolierten GUI-Test; Bedienung derzeit JSON-basiert |
| EVA-02: Klinische Fachfelder, filtern und exportieren | Implementiert mit Einschränkungen | Acht geforderte Fachfelder vorhanden; Filter Schema, Status, Einschluss, Volltext; CSV/JSON; keine spezifischen Filteroperatoren für jedes einzelne Feld |
| EVA-03: Mehrere Bewertungen / Bewerter / Zeit | Implementiert für lokalen Einzelplatz | Zwei getrennte Bewerterdatensätze bleiben erhalten; authentifizierte Teamidentitäten erst mit Teamserver |
| EVA-04: Keine automatisch abgeleitete Evidenz | Implementiert | Werte werden nicht aus Metadaten abgeleitet; manuelle Quelle explizit gekennzeichnet |

## Datensicherheit
- Kein Entfernen oder Überschreiben bibliografischer Daten durch den neuen Bewertungsworkflow.
- Bestehende Datenbanken werden vor der Schemaänderung vollständig nach `Backups` gesichert und auf Integrität geprüft.
- Bewertungen und Schemata liegen in der **lokalen** SQLite-Bibliothek, nicht im Browserspeicher.
- `SQLite`-Sicherungen, die nur einen bibliografischen JSON-Snapshot enthalten, reichen **nicht** als vollständiges Backup der klinischen Bewertungen: Bitte für eine Vollsicherung die SQLite-Datei sichern, während RefHub beendet ist.

## Gebündelte Windows-Abnahme (erforderlich)

**Vorbereitung:** v0.14.20 schließen und die Datei `%LOCALAPPDATA%\DIERS RefHub\RefHub_library.sqlite3` bei geschlossenem Dienst sichern. ZIP in eigenen Ordner entpacken und `RefHub_starten.bat` starten. Versionsanzeige v0.15.0 prüfen.

1. **Schema und Migration:** Im neuen Bereich **Clinical Evaluation** auf **Manage assessment schemas → Create clinical default → Save schema**. Es muss eine Vorlage mit den klinischen Feldern gespeichert werden. Bibliothek und PDFs müssen unverändert vorhanden sein.
2. **Zwei unabhängige Bewertungen:** Auf **+ New assessment** klicken, dieselbe Referenz und das Schema wählen, Bewerter `Tester A` eintragen. Einschlussentscheidung `Include`, Status `Draft`, eine kurze Begründung ausfüllen, speichern. Dasselbe mit `Tester B` und Einschluss `Exclude` wiederholen. **Erwartung:** zwei eigenständige Tabellenzeilen. Erste Bewertung bearbeiten; die zweite darf sich nicht ändern.
3. **Persistenz, Filter und Export:** RefHub beenden und neu starten. Beide Bewertungen müssen erhalten sein. Die Filter `Inclusion` und `Assessment status` ausprobieren und anschließend **Export CSV** und **Export JSON** ausführen. Die exportierten Einträge müssen die gewählten Bewertungen mit Bewerter und Zeitstempeln enthalten.

**Benötigte Zusatzdateien:** Nichts. **Benötigte Testdaten:** Eine bereits vorhandene Referenz aus der Bibliothek genügt. Bewertungstexte sind frei wählbare Testdaten; die Felder sind nicht automatisch fachlich bewertet.

## Offene Entwicklung
- Grafischer Editor für Bewertungsschemata statt JSON.
- Vollständige Zweisprachigkeit des neuen Clinical-Evaluation-Bereichs.
- Erweiterte feldspezifische Filterung/klinische Berichtsausgabe.
- Reale Windows-Abnahme nach obiger Anleitung.
- Teamidentitäten und gemeinsame Bewertungen erst im dafür vorgesehenen Teamserver-Milestone.
