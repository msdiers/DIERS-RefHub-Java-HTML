# DIERS RefHub v0.15.3 – Testbericht

**Datum:** 03.12.2026  
**Ausgangsversion:** v0.15.2  
**Status:** Automatische Prüfungen bestanden; Windows-Abnahme offen

## Tatsächlich ausgeführte Prüfungen

| Test | Ergebnis |
|---|---|
| Python-Unittests/-Integrationstests `python -m unittest discover -s tests -p 'test*.py' -q` | **203/203 bestanden** |
| JavaScript-Skripttests `tests/*.js` | **61/61 bestanden** |
| Python-Syntaxprüfung der Backendmodule | Bestanden |
| JavaScript-Syntaxprüfung des aus HTML extrahierten Skripts | Bestanden |
| Lokaler HTTP-Integrationstest: DELETE genau einer Bewertung, erneutes DELETE, JSON-Audit und verbotene fremde Origin | Bestanden; in Python-Suite enthalten |
| Migrationsprobe Schema 5 → 6 mit Bestandsbewertung und SQLite-Versions-Backup | Bestanden; in Python-Suite enthalten |
| JS-Funktionstests: Zahl >/<, Text Enthält/Gleich, HTML-Escaping und berichtsbeschränkende Filter | Bestanden; in JS-Suite enthalten |
| Isolierter Chromium-Browserablauf: klinische Übersicht, Zahlenfilter 2→1, HTML-Dateidownload, keine JavaScript-Laufzeitfehler | Bestanden; API simuliert |
| Browserzugriff auf echten lokalen Dienst | **Administrativ blockiert**; echte HTTP-API separat getestet |

### Wesentliche geprüfte Invarianten

- Eine gelöschte Bewertung entfernt **keine anderen Bewertungen** derselben Quelle.
- Referenz und Schema bleiben erhalten.
- Audit-Snapshot enthält den Originalinhalt vor dem Löschen.
- Zweite Löschung derselben ID wird abgewiesen; keine doppelte Audit-Historie.
- Fremde Web-Ursprünge dürfen Bewertungsdaten weder löschen noch Auditprotokolle lesen.
- Berichte enthalten ausschließlich aktuell gefilterte Bewertungen und maskieren HTML aus Benutzereingaben.
- SQLite vor/nach Migration bleibt intakt; vor Schemawechsel wird ein Backup erzeugt.

## Windows-Abnahme – bitte durchführen

**Vorbereitung:** RefHub beenden und SQLite-Datenbank sichern, Version 0.15.3 entpacken und über `RefHub_starten.bat` starten. Datenmigration erfolgt beim ersten Datenbankzugriff.

1. **Bewertung löschen:** Eine Referenz mit zwei Bewertungen verwenden (oder zwei Testbewertungen erstellen). In „Klinische Bewertung“ bei einer Bewertung auf **„Bewertung löschen“** klicken und die Rückfrage bestätigen. **Erwartung:** Nur die gewählte Bewertung verschwindet, die andere bleibt und die Referenz ist unverändert. **„Auditprotokoll als JSON“** muss den gelöschten Eintrag mit dem früheren Feldwert enthalten.
2. **Individuelle Felder filtern:** Ein Schema mit numerischem Feld (z. B. „Score“) und zwei Bewertungen mit verschiedenen Werten wählen. Unter **„Nach Schemafeld filtern“** das Feld wählen, **„Größer als“** einstellen und einen Schwellwert zwischen beiden Werten eingeben. **Erwartung:** Nur die passende Bewertung wird angezeigt. Anschließend den Filter zurücksetzen.
3. **Bericht exportieren:** Einen klinischen Filter aktivieren und **„HTML-Bericht herunterladen“** klicken. Die Datei in einem Browser öffnen. **Erwartung:** Titel, Schema, Bewerter und sämtliche definierten Feldangaben für jede passende Bewertung sind sichtbar; ausgeschlossene Bewertungen fehlen. Prüfe anschließend die Druckvorschau.

**Zusatzdateien:** Nichts erforderlich. Die Tests aus v0.15.2 müssen nicht wiederholt werden.

## Offene Grenzen

- Der umfassende End-to-End-Betrieb unter Windows ist nicht in dieser Linux-Testumgebung abgenommen.
- Das Audit ist eine lokal gespeicherte Dokumentation von Löschungen, nicht gegen administrative Änderungen oder Manipulation der SQLite-Datei geschützt.
- HTML ist für druckbare Bewertungsberichte vorgesehen; ein eigenständiger DOCX-/PDF-Berichtsexport ist in dieser Version **nicht** implementiert.
- Für das neue Schema 6 gilt: Eine Rückkehr zur vorherigen Anwendungsversion ohne vorherige Rücksicherung ist nicht unterstützt.
