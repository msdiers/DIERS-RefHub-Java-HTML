# DIERS RefHub v0.15.2 – Änderungsliste

**Basis:** v0.15.1, deren Windows-Abnahme der Nutzer bestätigt hat.

## Neu / geändert
1. **Schema löschen:** Unbenutzte klinische Bewertungsschemata können nach Sicherheitsabfrage endgültig aus SQLite entfernt werden.
2. **Benutzte Schemata archivieren:** Wenn Bewertungen existieren, wird statt einer destruktiven Löschung das Schema archiviert. Bestehende Bewertungen, individuelle Felddefinitionen und erfasste Werte bleiben dauerhaft zuordenbar. Archivierte Schemata stehen für neue Bewertungen nicht mehr zur Auswahl; bereits bestehende Bewertungen lassen sich weiter bearbeiten.
3. **Schemafeldliste:** Unter „Bewertungsschemata verwalten“ können die Felder jedes Schemas einschließlich Typ, Pflichtfeldstatus und Auswahlwerten aufgeklappt werden.
4. **Bewertungsangaben anzeigen:** In der Tabelle „Klinische Bewertung“ zeigt „Angaben anzeigen“ alle tatsächlich ausgefüllten individuellen Schemafelder mit ihrer Feldbezeichnung; der Text wird HTML-sicher ausgegeben.
5. **DE/EN:** Neue Bedienfunktionen und Statushinweise sind deutsch und englisch verfügbar.
6. **SQLite-Migration 4 → 5:** Neues optionales Archivierungsdatum `archived_at`; automatische Integritätsgeprüfte SQLite-Sicherung vor Migration, vorhandene Referenzen/Bewertungen bleiben erhalten.

## Unverändert
- Bibliografische Referenzen und Gruppenzugehörigkeiten.
- Manuelle klinische Bewertungslogik, unabhängige Bewerter, CSV/JSON-Export.
- Export Studio, Research Hub, Full Text Finder.

## Zu beachten
- Archivieren statt Löschen bei bereits verwendeten Schemata ist ein bewusster Schutz vor dem Verlust historischer Bewertungsgrundlagen.
