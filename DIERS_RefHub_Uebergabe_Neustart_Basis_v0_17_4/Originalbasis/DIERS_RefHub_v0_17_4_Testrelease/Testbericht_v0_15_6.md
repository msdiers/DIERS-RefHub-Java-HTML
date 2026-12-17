# DIERS RefHub v0.15.6 – Testbericht

## Umfang
Bewertungsprojekte, projektgetrennter Bewertervergleich, dokumentierte manuelle Konsensentscheidungen, Konsenshistorie, SQLite-Migration Schema 6 → 7.

## Durchgeführte Tests

| Prüfung | Ergebnis |
|---|---|
| Python-Gesamtregression (`python -m unittest discover -s tests -p test*.py -q`) | **208/208 bestanden** (Gesamtlauf) |
| JavaScript-Regressionsskripte (`tests/test*.js`, mit einzelnem Timeout) | **64/64 bestanden** |
| Neue Python-Projekt-/Konsenstests | **3/3 bestanden**, in Gesamtzahl enthalten |
| Projektgrenzen im JS-Vergleich (auch dieselbe Publikation / dasselbe Schema in unterschiedlichen Projekten) | **Bestanden** |
| Lokaler HTTP-Aufruf für Projektanlage / Listen und Ablehnung fremder Origins | **Bestanden** |
| Gespeicherte manuelle Konsensentscheidung und Revision mit Historieneintrag | **Bestanden** |
| Browserprüfung mit isolierter Chromium-Seite, simulierten API-Antworten | **Bestanden**: Projektfilter, Vergleich, Konsens speichern, Übersicht wieder öffnen |
| Python- und JavaScript-Syntaxprüfung | **Bestanden** |

## Datenmigration / Integrität
Beim Wechsel auf Schema 7 erstellt die bestehende Migrationslogik vor der Änderung eine SQLite-Sicherung. Die zusätzliche `project_id`-Spalte erhält für alle alten Bewertungen einen leeren Standardwert; diese Bewertungen bleiben abrufbar. Die neuen Tests prüfen die Trennung von zwei Projekten, ungültige Zuordnungen, unabhängige Bewerter, die Aktualisierung eines Konsens mit Historieneintrag und `PRAGMA integrity_check`.

## Einschränkungen der Prüfumgebung
Der Browserendtest verwendet eine isolierte Seite mit simulierten API-Antworten. Echte HTTP-/SQLite-Tests wurden separat ausgeführt. Eine vollständig gekoppelte Windows-End-to-End-Abnahme einschließlich der lokalen Datenmigration auf dem Ziel-PC ist **nicht** automatisiert nachgewiesen.

## Windows-Abnahme – bitte nur diese neuen Funktionen testen

1. **Projektanlage:** Unter Klinische Bewertung → „Bewertungsprojekt erstellen“ zwei Projekte (z.B. „Formetric“ und „Pedogait“) anlegen. Neue Bewertungen lassen sich einem Projekt zuordnen. Bisherige Bewertungen sollten weiter unter „Ohne Projekt“ sichtbar sein.
2. **Projektgrenzen:** Dieselbe Referenz mit demselben Schema in Projekt „Formetric“ durch Bewerter A und B, in „Pedogait“ durch C und D bewerten. Der Vergleich muss pro Projekt getrennte Tabellen erzeugen. Projektfilter wechseln und CSV auf `project_id` prüfen.
3. **Konsens:** Im Vergleich von A und B „Konsens dokumentieren“ nutzen, Entscheidung, Entscheider und Begründung speichern. Unter „Konsensentscheidungen“ den Eintrag prüfen. Entscheidung erneut ändern; anschließend Konsens und Konsensverlauf als JSON exportieren und Original/Zwischenstand prüfen.
4. **Persistenz:** Anwendung neu starten; Projekte, Bewertungen und Konsens müssen erhalten bleiben.

**Zusatzdateien:** Nichts erforderlich. **Vor Upgrade:** SQLite-Datenbank bei beendeter Anwendung sichern.

## Version und Status
Version **0.15.6**, siebte Iteration im vereinbarten maximal zehn Iterationen umfassenden 0.15-Plan. Automatische Tests bestanden; Windows-Abnahme offen.
