# Architekturentscheidungen – PWA v0.6.0

## Releasezuschnitt

v0.6.0 setzt den lokalen Sammel-Export angehängter PDFs um. Teamserver, ACL, Synchronisierung und die übrigen PWA-Funktionen entsprechen dem v0.5.0-Pilotstand; diese Version erweitert sie, macht daraus aber keine Produktionsfreigabe.

## Auswahl und Datenquelle

- Die bestehende Referenz-Checkbox-Auswahl wird verwendet. Sobald mindestens eine Referenz markiert ist, erscheint der ZIP-Export-Button in der Mehrfachaktionsleiste.
- Der Client liest nur Anhänge aus dem lokalen IndexedDB-`attachments`-Store, deren `refId` in der expliziten Referenzauswahl enthalten ist.
- Jeder Inhalt wird vor dem Archivieren auf `Blob`, Mindestgröße und `%PDF-`-Signatur geprüft. Fehlende Anhänge werden übersprungen; eine Auswahl ohne PDFs erzeugt eine erklärende Fehlermeldung.
- Exportiert wird keine Bibliotheks- oder Metadatenkopie. Der Vorgang lädt nichts auf den Teamserver und ändert den lokalen Datenbestand nicht.

## ZIP-Format und Dateinamen

- Das Archiv ist ein ZIP32-Archiv mit „stored“/unkomprimierten Einträgen. PDFs sind üblicherweise bereits komprimiert; erneute Kompression würde meist nur Rechenzeit kosten.
- CRC32 wird blockweise aus dem Blob-Stream berechnet. ZIP-Header und UTF-8-Dateinamen werden im Browser erzeugt; einzelne und gesamte Größen außerhalb ZIP32 werden mit sichtbarem Fehler abgewiesen.
- Jeder Datensatz erhält einen eigenen Ordner aus Laufnummer und bereinigtem Titel. Dateinamen werden auf Basename begrenzt, Pfad-/Steuerzeichen werden ersetzt und identische Namen innerhalb eines Ordners erhalten einen numerischen Suffix.
- Der Download verwendet ein zeitlich begrenzt verfügbares Object-URL-Blob. Die tatsächliche Kapazität hängt vom Browser und dessen verfügbarem Speicher ab.

## Weiterhin offen

Die Auswahl mehrerer PDFs exportiert ausschließlich lokale Anhänge. Gesonderte Freigabe und Download geteilter Teamdateien, serverseitige Dateiberechtigungen, klinische Teamdaten, CSL-Stile und Word-Integration bleiben außerhalb dieses Releases. Auch die produktive Abnahme des Teamservers, echte IT-Identität/TLS und Lasttests sind offen.
