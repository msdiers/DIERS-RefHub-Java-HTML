# DIERS RefHub v0.15.5 – Testbericht

**Stand:** 03.12.2026 · **Ausgangsversion:** v0.15.4 · **Freigabestatus:** automatisiert geprüft, Windows-Abnahme ausstehend

## Tatsächlich ausgeführte Tests

| Test | Ergebnis |
|---|---|
| `python -m unittest discover -s tests -q` | **205/205 bestanden** |
| Alle `tests/*.js` einzeln mit Node.js und maximal 10 Sekunden Laufzeit | **63/63 bestanden** |
| `python -m py_compile refhub_clinical.py refhub_local.py` | Bestanden |
| `node --check` der zwei Inline-JavaScript-Blöcke | Bestanden |
| Neuer Backend-Test: Schema archivieren → reaktivieren → ursprüngliche Daten unverändert → weitere Bewertung möglich | Bestanden |
| Neuer HTTP-Test: Reaktivierung per lokalem POST, unerlaubte Origin wird abgewiesen | Bestanden |
| Neuer JS-Funktionstest: Gegenüberstellung, Gleich-/Abweichungsstatus, HTML-Escaping, Filter, CSV | Bestanden |

**Testeinschränkungen:** Der JavaScript-Test für die neue Vergleichsdarstellung verwendet eine isolierte Laufzeit mit simulierten Anzeigeelementen; er ist keine vollständige Prüfung des echten Windows-Browserfensters. Die lokale HTTP-Schnittstelle wurde dagegen im realen Server getestet. Kein Live-Word-Test erforderlich. Keine Datenbankmigration (weiter SQLite-Version 6).

## Gezielte Windows-Abnahme

**Voraussetzung:** RefHub beenden und SQLite-Datenbank sichern, ZIP entpacken und `RefHub_starten.bat` starten. Versionsangabe `0.15.5` prüfen.

1. **Schema reaktivieren:** Ein bereits verwendetes Schema archivieren. „Bewertungsschemata verwalten“ → „Archivierte Schemata anzeigen“ → „Schema reaktivieren“. Kontrollieren, dass die alten Bewertungen erhalten bleiben und das Schema wieder für eine neue Bewertung auswählbar ist. Bisherige Felddefinitionen dürfen sich nicht ändern.
2. **Bewertungen vergleichen:** Zu derselben Referenz und demselben Schema Bewertungen mit zwei verschiedenen Bewertern anlegen. Ein Feld (z. B. „Methodische Qualität“) mit unterschiedlichen Werten, ein weiteres Feld mit gleichem Wert belegen. „Bewertungen vergleichen“ öffnen: Es muss eine Gegenüberstellung mit „Unterschiedlich“ bzw. „Gleich“ erscheinen. Eine einzige Bewertung derselben Referenz darf keine Vergleichsgruppe bilden.
3. **Vergleichs-CSV und Filter:** CSV herunterladen und in Excel öffnen; die Werte und Bewerter müssen stimmen. Optional einen Schemafilter setzen; fremde Referenzen/Schemata dürfen dann nicht im Vergleich erscheinen.

**Benötigte Zusatzdateien:** Nichts. Alle bestehenden Tests aus v0.15.4 gelten als bereits abgenommen und müssen nicht erneut erfolgen.

## Meilensteinsteuerung

v0.15.5 ist die **sechste Entwicklungsiteration** (v0.15.0 bis .5) innerhalb der maximal zehn gewünschten Iterationen. Der Milestone ist noch nicht formal abgeschlossen. Für die verbleibenden Iterationen werden die offenen klinischen Pflichtfunktionen, strukturierte Bewertungsausgaben und eine gebündelte finale Abnahme priorisiert; keine Einzelreleases für kosmetische Details.
