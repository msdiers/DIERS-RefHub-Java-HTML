# Architekturentscheidungen – PWA v0.7.0

## Freigabemodell

- Bibliografische Referenzen und PDF-Anhänge werden getrennt freigegeben. Die vorhandene explizite Referenzfreigabe sendet keine Anhänge.
- Die Teamreferenzansicht bietet nur Ownern/Bearbeitern passende lokale Anhänge derselben Referenz an. Der Nutzer wählt eine einzelne Datei und bestätigt vor dem Upload.
- Eine erfolgreiche Freigabe erzeugt eine Teamkopie; die lokale IndexedDB-Datei wird weder verschoben noch gelöscht. Entfernen löscht nur die Teamkopie.
- Jeder authentifizierte Sammlungsmitglied kann freigegebene PDFs lesen und herunterladen. Owner/Bearbeiter können schreiben und entfernen; Leser können das nicht. Eine zusätzliche ACL pro PDF ist nicht umgesetzt.

## Serverpfad und Integrität

- PWA-spezifische Endpunkte liegen unter `/v1/collections/{cid}/assets/pdf/{rid}[/{sha256}]`. Sie akzeptieren Referenz-IDs aus der PWA (`ref-…`) sowie die bereits unterstützten UUIDs.
- Die serverseitige Prüfung erfolgt bei jeder Anfrage über Token und Sammlungsmitgliedschaft. Direkter URL-Zugriff ohne Berechtigung gibt keinen Dateiinhalt heraus.
- Uploads enthalten einen Dateinamen und Base64-kodierte Bytes. Der Server prüft Digest, PDF-Struktur und Dateigröße bis 8 MiB; Downloads prüfen zusätzlich Dateiname, Signatur und SHA-256 im Client.
- Die vorhandene `team_assets`-Tabelle speichert die Bytes in SQLite. `asset_audit` dokumentiert Freigabe, Entfernung und Referenzlöschung. Es ist keine Schemaänderung erforderlich; bestehende Datenbankbackups enthalten auch die Team-PDFs.

## Offline- und Betriebsgrenzen

- Team-PDF-Anfragen laufen am Service Worker vorbei und werden mit `Cache-Control: no-store` beantwortet. Teamdateien werden weder in IndexedDB zwischengespeichert noch in die Offline-Outbox aufgenommen.
- Bereits heruntergeladene lokale Kopien können serverseitig nicht zurückgerufen werden. Browserprofil-Daten sind unverschlüsselt.
- Sammlungsmemberschaft ist die Lesegrenze für Team-PDFs; differenzierte Datei-Berechtigungen, Unternehmens-SSO, produktive TLS- und Betriebsabnahme sowie Lasttests bleiben offen.
