# DIERS RefHub v0.15.2 – Testbericht

**Stand:** 01.12.2026 · **Ausgangsversion:** v0.15.1.

## Tatsächlich ausgeführte automatische Prüfungen
- **199/199 Python-Unittests bestanden**, einschließlich vier neuer Tests für Löschen/Archivieren, Referenzintegrität, fortbestehende Bewertungen und Schema-4→5-Migration.
- **60/60 JavaScript-Testskripte bestanden**, einschließlich neuem Test für selbst definierte Feldwerte, sichere HTML-Ausgabe und DE/EN.
- **Echter lokaler HTTP-Integrationstest bestanden:** Schema anlegen; unbenutztes Schema löschen; verwendetes Schema archivieren; Bewertungsbestand danach lesen; neue Bewertungen mit archiviertem Schema abweisen; fremde Origin und unbekannte ID abweisen.
- **Isolierter Chromium-Bedienablauf bestanden** (mit simulierter API): eigenes Schema anlegen; Felddefinitionen aufklappen; unbenutztes Schema löschen; selbst definierte Bewertungsangaben anzeigen; verwendetes Schema archivieren, ohne bestehende Bewertung zu entfernen.
- SQLite-Migration 4→5 wird durch Sicherung vor der Änderung abgesichert. Migrationsdatei wurde auf `PRAGMA integrity_check = ok` und alten Versionsstand überprüft.

## Abnahme auf Windows – offen
**Test A (Löschen):** „Klinische Bewertung → Bewertungsschemata verwalten“, ein unbenutztes Testschema erstellen und über „Schema löschen“ entfernen. Danach darf es nicht mehr angezeigt werden.

**Test B (Archivierung und Feldwerte):** Ein eigenes Schema mit mindestens einem individuellen Feld erstellen; eine Bewertung damit speichern. In der Bewertungsübersicht „Angaben anzeigen“ anklicken; der gespeicherte Wert muss mit Feldname erscheinen. Anschließend in der Schemaverwaltung „Schema archivieren“ wählen; vorhandene Bewertung muss erhalten bleiben, das archivierte Schema darf für neue Bewertungen nicht mehr auswählbar sein.

**Zusatzdateien:** Nichts erforderlich. **Vor dem Versionswechsel:** vollständige SQLite-Datenbank sichern.

## Grenzen
- Die grafische Prüfung erfolgte isoliert in Chromium mit simulierter API; der serverseitige HTTP-Integrationstest erfolgte separat auf dem echten lokalen Python-Dienst. Ein End-to-End-Test auf dem Windows-PC des Anwenders steht noch aus.
- v0.15 ist damit weiterhin ein Entwicklungs-Milestone, kein formal abgeschlossenes Gesamtprodukt.
