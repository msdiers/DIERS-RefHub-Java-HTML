# DIERS RefHub v0.15.4 – Änderungsliste

**Basis:** v0.15.3. **Datenbank:** Schema 6 unverändert; keine Migration.

1. **Klinischer Zahlenfilter:** Vergleiche `>` und `<` erkennen jetzt numerische Werte auch in einem als **Text** definierten Schemafeld, etwa `Methodische Qualität = "2"` bei `größer als 1`. Numerische Eingaben mit deutschem Dezimalkomma werden unterstützt; nichtnumerische Inhalte werden nicht als Zahlen verglichen. Echte numerische und ISO-Datumsfelder bleiben unterstützt.
2. **Schema-Verwaltung:** Aktion **„Schema entfernen“** für aktive Schemata wieder eindeutig sichtbar. Ein unbenutztes Schema wird nach Bestätigung endgültig gelöscht; bei bereits verwendeten Schemata bleibt die sichere Archivierung erhalten. Archivierte Schemata lassen sich in der Schema-Verwaltung über **„Archivierte Schemata anzeigen“** anzeigen bzw. wieder ausblenden. Archivierte Schemata bleiben zur Dokumentation vorhandener Bewertungen in SQLite erhalten.
3. **Optionales Modul:** **Einstellungen → Klinische Bewertung (optional)** blendet den klinischen Hauptnavigationsbereich ein oder aus. Bei neuen Installationen ohne klinische Datensätze ist er standardmäßig ausgeblendet. Bei einem Upgrade mit vorhandenen klinischen Schemata/Bewertungen wird der Bereich automatisch eingeblendet. Die Einstellung wird lokal im UI-Browserspeicher persistiert; Ausblenden verändert keinerlei Schemata, Bewertungen oder Auditdaten. Der lokale Backend-Dienst bleibt Bestandteil des Pakets; es handelt sich noch nicht um einen getrennt installierbaren Modul-Baustein.

Die Bibliotheks- und Exportfunktionen wurden nicht fachlich verändert.
