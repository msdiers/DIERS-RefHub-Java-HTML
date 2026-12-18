# Architekturentscheidungen – DIERS RefHub PWA v0.10.0

## Exportpfad

Die PWA bereitet die bearbeitete Literaturvorschau im Browser auf und sendet ausschließlich diese Exportdaten an `POST /api/export/docx` oder `POST /api/export/pdf`. Der Browser-API-Adapter leitet nur diese festgelegten same-origin-Routen an den Python-Teamserver weiter. Der Server erstellt das Word-Dokument mit dem bestehenden `refhub_word_export`-Modul; die PDF-Konvertierung läuft optional über das vorhandene lokale Word-/LibreOffice-Modul.

Die Word-Endpunkte sind auf `localhost` und `127.0.0.1` beschränkt und prüfen den Host sowie einen vorhandenen Origin-Header. Der Teamserver wird dadurch nicht zu einem allgemeinen Dokument-Konvertierungsdienst für Clients im LAN.

## DOTX-Vorlagen

- Die Standardvorlage wird aus dem unveränderten Originalsnapshot gelesen.
- Eigene Vorlagen liegen unter `WordTemplates` neben der konfigurierten Teamserver-Datenbank, nicht in der privaten Bibliothek und nicht im Team-Backup.
- Eine Vorlage wird nur nach Größen-, ZIP-CRC-, OOXML-Typ- und Einfügemarkenprüfung atomar unter dem SHA-256 ihrer Bytes gespeichert.
- Exportdaten enthalten eine Template-ID, keinen Dateipfad. Der Server akzeptiert für eigene Vorlagen ausschließlich 64-stellige SHA-256-IDs und verhindert Symlink-/Pfad-Ausbrüche.
- Die Originalvorlage wird nie verändert. Für benutzerdefinierte Vorlagen wird nur der Absatz mit `REFHUB_REFERENCES` ersetzt; anderer Dokumenttext bleibt erhalten.

## Grenzen

DOCX-Erzeugung und Template-Verwaltung sind in lokalen Servertests geprüft. PDF-Routen und MIME-Ausgabe sind mit einem isolierten Konverterstub geprüft, nicht mit einer installierten Word-/LibreOffice-Version. Produktivinstallation, Zertifikats-/Identitätskonzept, Last-/Betriebsabnahme, vollständige Word-Kompatibilität und übrige offene Lastenheftpunkte bleiben außerhalb von v0.10.0.
