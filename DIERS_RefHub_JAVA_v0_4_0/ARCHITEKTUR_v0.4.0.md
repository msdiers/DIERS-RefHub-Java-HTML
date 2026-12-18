# Architekturentscheidungen – PWA v0.4.0

## Ausgangsbasis und Laufzeit

v0.4.0 ist eine unabhängige Kopie des v0.3.0-Stands. Die HTML-/CSS-Oberfläche wird weiterhin aus `original-v0.17.4/DIERS_RefHub_v0_16_6.html` generiert. Der normale Betrieb benötigt kein lokales Python-Backend.

## Recherche

- Die drei Suchadapter laufen im lokalen Fetch-Adapter und verwenden feste HTTPS-Endpunkte für NCBI PubMed, Europe PMC und OpenAlex.
- Suchbegriff und unterstützte Suchsyntax werden unverändert an den ausgewählten Anbieter übergeben. Abfragefehler werden mit HTTP-Status, Zeitlimit und Antwortgrößenbegrenzung zurückgegeben.
- Ergebnisse werden auf das bestehende RefHub-Datensatzformat normalisiert. Import und Dublettenprüfung verbleiben beim vorhandenen UI-/Importpfad.
- Suchprotokolle und Fortsetzungsparameter werden im IndexedDB-Arbeitsbereich gespeichert. Providerantworten werden nicht gecacht.
- Scholar-/ResearchGate-Unterstützung bleibt eine vom Nutzer gestartete Browsernavigation ohne Scraping oder Credential-Übernahme.

## Volltextsuche

- DOI-Fundstellen werden aus OpenAlex-Standorten und Crossref-Links erzeugt. Nur HTTPS-URLs ohne Credentials oder lokale Hostnamen werden ausgegeben.
- Lizenz-/Versionsangaben sind Metadatenhinweise; ein Fundstellenlink beweist weder frei zugänglichen Inhalt noch Nutzungsrechte.
- Es gibt keinen automatischen Download oder Paywall-Zugriff. Manuelle PDF-Auswahl nutzt den bestehenden lokalen PDF-Upload mit `%PDF-`-Signaturprüfung.

## Klinische Daten

- Klinische Daten liegen als eigenes Objekt im bestehenden IndexedDB-`state`-Store. Änderungen an Bewertungen werden in einer einzelnen IndexedDB-Readwrite-Transaktion atomar gespeichert.
- Schemas werden strikt typisiert validiert. Ein Schema, das bereits Bewertungen trägt, bleibt unverändert und kann nur archiviert/reactiviert werden.
- Bewertungsidentität (Referenz, Schema, Bewerter und Projekt) ist nach dem Erstellen unveränderlich. Jede Bewertung ist als manuell erfasst markiert; unabhängige Bewertungen werden nicht automatisch vereinigt.
- Konsens wird erst nach mindestens zwei unterschiedlichen Bewertern explizit gespeichert. Änderungen erzeugen einen lokalen Verlauf; Löschungen einer Bewertung erstellen einen Snapshot im Audit.
- Projektberichte sind beschreibende Aggregationen; sie leiten keine klinische Evidenz ab.
- Neue Browserbackups exportieren die klinischen Daten. Beim Import älterer Backups ohne klinischen Abschnitt bleibt der vorhandene klinische Zustand erhalten.
- Schema-7-Migrationspakete mit `legacyTables` werden in dieselbe klinische Struktur überführt; ungültige JSON-Spalten brechen den Import vor der IndexedDB-Transaktion ab.

## Offline-, Datenschutz- und Herkunftsgrenzen

Die App-Shell ist offline verfügbar; externe Recherche benötigt Netzverbindung. Bibliothek, PDFs und klinische Daten verbleiben lokal im Browserprofil. Recherchebegriffe/DOIs werden bei Suche an den gewählten öffentlichen Anbieter übermittelt. Browserdaten sind nicht automatisch verschlüsselt. Teamserver/ACL/Sync, persistente Volltext-Fundstellen, PDF-Textindex/OCR und Word-Anbindung bleiben offen.
