# DIERS RefHub v0.16.0 – Änderungsliste

**Entwicklungszweig:** Word-Integration · **Ausgangspunkt:** eingefrorene v0.15.9.

## Neu
1. `refhub_word_live.py`: schreibgeschützter Referenz-/Zitationsrenderer mit stabilen Referenz-IDs, deduplizierter und nach Word-Reihenfolge rekonstruierter Bibliografie sowie Fehlern für fehlende Quellen.
2. Neue Read-only-Such-API `GET /api/word/live/references` und Render-API `POST /api/word/live/render`; begrenzte Anfragengrößen und Origin-Prüfung. Bei der Renderanfrage gibt es keine Mutation der SQLite-Referenzen.
3. `Word_Integration/RefHub_Word.ps1`: Windows-PowerShell-COM-Brücke mit Word-Content-Controls, Quellenwahl über `Out-GridView`, Refresh und Dokumentvariablen für den Darstellungsmodus; drei BAT-Startpunkte. Marker `RH:C:<ID>` / `RH:BIB` verbleiben beim Speichern im Dokument.
4. Zwei technische Darstellungsmodi (`author-year-preview`, `numeric-preview`) mit Dokumentrefresh; ausdrücklich **nicht** als APA 7/Vancouver/CSL implementiert oder freigegeben.
5. Neue HTML-Datei `DIERS_RefHub_v0_16_0.html`, aktualisierte Health-Versionsnummer 0.16.0; Original-HTML v0.15.9 im Paket unverändert behalten. Andere Bibliotheks-/Clinical-Funktionen nicht gezielt geändert.
6. Neue Python- und JS-Tests, POC-Anleitung, Testbericht; Versionsprüfungen in betroffenen Python-Regressionstests angepasst.

## Nicht implementiert / offen
- Vollwertiges in Word installiertes Office-Add-in/Ribbon, automatische Hintergrundaktualisierung und Word-Ereignisabonnements.
- Echte CSL-Engine, importierbare `.csl`-Stile, disambiguierte Zitationen, journalgerechte bibliografische Syntax.
- Verifizierte Windows-Word-/COM-Lauffähigkeit einschließlich Unternehmensinstallation, Copy/Paste und Word-Neustart.

**Datenbestand:** unveränderte SQLite-Schema-Version 7; keine Datenmigration oder Bibliotheksüberschreibung.
