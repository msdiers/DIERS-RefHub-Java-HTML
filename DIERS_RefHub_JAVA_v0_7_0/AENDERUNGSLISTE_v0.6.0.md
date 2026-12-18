# Änderungsliste – DIERS RefHub PWA v0.6.0

## PDF-Sammel-Export

- Die Bibliotheks-Mehrfachauswahl erhält bei mindestens einer markierten Referenz die Aktion **PDFs als ZIP exportieren**.
- Das Archiv enthält sämtliche lokalen PDF-Anhänge der markierten Referenzen. Datensätze ohne PDF werden übersprungen; bei fehlenden Anhängen erscheint ein Hinweis, und identische Dateinamen werden im Archiv eindeutig nummeriert.
- Exportiert wird ausschließlich aus dem lokalen IndexedDB-Anhangspeicher. Der Vorgang lädt keine Daten zu einem Server hoch und verändert weder Referenzen noch Anhänge.
- ZIP-Einträge werden ohne erneute Kompression erstellt, mit UTF-8-Dateinamen und CRC32-Prüfsummen. Unsichere Pfadzeichen werden bereinigt; nicht unterstützte ZIP32-Größen führen zu einem sichtbaren Fehler.

## Versions- und Lieferumfang

- PWA, Build-Ausgabe, Teamserver-Health und Paket auf v0.6.0 aktualisiert.
- v0.5.0 bleibt als eigenständige Version erhalten; der bestehende Teamdatenbankpfad bleibt aus Upgrade-Kompatibilität bestehen.
- Gemeinsame Team-PDFs, klinische Daten, CSL-Stile und Word-Integration sind weiterhin nicht umgesetzt. Der neue ZIP-Export betrifft ausschließlich private lokale PDF-Anhänge.
