# DIERS RefHub v0.15.9 – Änderungsliste

**Milestone:** Klinische Literaturbewertung · **Iterationsstand:** 10/10 (Abschluss-Testrelease)

## Neu / korrigiert

1. **Projektbezogene Bewertungsauswertung – Dialoglayout korrigiert:** Das Pop-up besitzt eine auf die sichtbare Fensterhöhe begrenzte Gesamthöhe und eine adaptive Breite bis 1060 px. Es kann nicht mehr wegen einer langen Projektliste über den unteren Bildschirmrand hinausragen.
2. **Scrollverhalten getrennt:** Überschrift und Kennzahlen liegen im Kopfbereich; die Ergebnistabelle erhält einen eigenen vertikalen und bei Bedarf horizontalen Scrollbereich mit fixierter Tabellenüberschrift.
3. **Exportaktionen dauerhaft zugänglich:** HTML-Bericht, Projektübersicht-CSV, Detail-CSV und Schließen bleiben als eigenständiger Fußbereich innerhalb des Dialogs sichtbar. Bei besonders knappen Fensterhöhen ist dieser Bereich bei Bedarf selbst scrollbar.
4. **Responsives Verhalten:** Dialog bei 1280×800, 920×600 und 520×420 Pixel in Chromium überprüft (90 Tabellenzeilen).
5. **Abwärtskompatibilität:** Berichtsdaten, API-Antworten, CSV-Formate, HTML-Bericht, bestehende Datenbank (SQLite-Schema 7) und die klinischen Arbeitsregister bleiben unverändert. Kein Eingriff in Benutzerbewertungen oder Referenzen.

## Keine weiteren Funktionsänderungen

Die Ergebnisse der Windows-Abnahme v0.15.8 und die eingereichten CSV-Dateien waren konsistent: 2 Bewerterzeilen (Detail-CSV) und 1 Vergleichsgruppe (Projekt-CSV). Die letzten Tests und der Abschlussstatus sind im gesonderten Testbericht dokumentiert.
