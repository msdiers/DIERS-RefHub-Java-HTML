# Architekturentscheidungen – PWA v0.5.0

## Releasezuschnitt

v0.5.0 ist eine unabhängige Kopie von v0.4.0. Das Ziel ist ein begrenzter Teamserver-Pilot für gemeinsame bibliografische Sammlungen. Die PWA besitzt weiterhin eine lokale private Bibliothek; Teamdaten werden separat und nur nach ausdrücklicher Aktion übertragen. Der Stand ist keine Produktionsfreigabe und erfüllt nicht den gesamten Umfang aus `02_SCOPE_0_17_MULTIUSER.md`.

## Laufzeit und Vertrauensgrenzen

- `build_pwa.py` generiert `index.html` und Legacy-JavaScript aus dem Originalsnapshot; `pwa-bootstrap.js` bindet die PWA- und Teamfunktionen an.
- `team_server.py` liefert statische PWA-Dateien und die API unter derselben Origin aus. SQLite liegt auf dem Server, nicht auf einem gemeinsam beschreibbaren SMB-Pfad.
- Standardbindung ist `127.0.0.1`. Jede andere IPv4-Bindung erfordert TLS-Zertifikat und Schlüssel; TLS 1.2 ist Minimum. Das ersetzt keine IT-Prüfung, Firewall-/Diensthärtung oder Zertifikatsverwaltung.
- Benutzer werden lokal durch Administration angelegt. Das einmalig angezeigte Bearer-Token wird serverseitig gehasht gespeichert und vom Client nur im Arbeitsspeicher gehalten. Dies ist ein Pilot-Authentifizierungsmodell, keine AD-/SSO-Integration.
- Jede Team-API-Anfrage authentifiziert das Token und prüft Mitgliedschaft/Rolle serverseitig. CORS wird nicht als Authentifizierung oder Berechtigung verwendet.

## Teamdatenmodell und Synchronisierung

- Sammlungen besitzen Owner, Editor und Reader. Nur der Owner verwaltet Mitglieder; Leser können nicht schreiben. Neue Sammlungen und Mitgliedschaften werden nicht automatisch freigegeben.
- Teamreferenzen verwenden `ref-...` IDs und eine Bibliografiefeld-Allowlist. Das Team-API lehnt private Felder wie Notizen ab. Bewertungen, private Tags/Notizen und PDFs werden nicht synchronisiert.
- Änderungen enthalten erwartete Revisionen. Abweichungen liefern HTTP 409; idempotente Operation-IDs verhindern doppelte Anwendung eines wiederholten Schreibvorgangs. Die API schreibt Auditdaten mit Benutzer, Zeitpunkt und geänderten Feldern.
- Browserseitige Teamdaten liegen in getrennten IndexedDB-Schlüsseln, nach Server-Origin und Benutzer-ID gruppiert. Die Outbox hält Offlineänderungen bis zum Sync; Konflikte werden als getrennte lokale Zustände dargestellt und müssen aufgelöst werden.
- Membership-/Tokenentzug wird bei Serveranfragen durchgesetzt. Beim nächsten Kontakt entfernt der Client nicht mehr autorisierte Teamdaten. Ein Server kann Offlinekopien auf getrennten Geräten nicht löschen.

## Service Worker, Cache und Datenschutz

Der Service Worker cached die statische App-Shell, aber keine `/api/`- oder `/v1/`-Antworten. Teamantworten tragen `Cache-Control: no-store`; entscheidend ist zusätzlich das explizite Bypass im Service Worker. Der generierte Cache-Identifier berücksichtigt auch den normalisierten Service-Worker-Quelltext, damit eine Änderung an der Cache-Policy alte Caches ersetzt.

Lokale IndexedDB-Daten und PDF-Anhänge sind nicht automatisch verschlüsselt. Offline-Tokenverifier und Team-Snapshots bleiben auf dem Browserprofil dieses Geräts. Backupdateien und Serverdatenbanken enthalten vertrauliche Metadaten und sind entsprechend zu schützen.

## Serverbetrieb und Backup

Der Server verwendet Python-Standardbibliothek und SQLite. CLI unterstützt Konto-/Tokenverwaltung, widerrufene Benutzer und einen konsistenten Datenbankbackup mit SQLite-Backup-API und Integritätsprüfung. Backupziel darf nicht bereits existieren. Es gibt keine automatische Rotation, Wiederherstellungsplanung, PDF-/CSL-Dateiablage, Lastabnahme oder Monitoring.

## Nicht implementierte Bereiche und offene Entscheidungen

- Gemeinsame PDFs/Anhänge, CSL-Stile, klinische Bewertungen, Teamnotizen und Word-Integration
- AD/SSO, Benutzerprovisionierung und Produktionsschlüsselverwaltung
- Zielbetriebssystem, TLS-/Zertifikatsrichtlinie, Netz/VPN, Lastziel und Referenzhardware
- Offline-Konflikt-/Widerrufsabnahme mit mehreren unabhängigen Browserprofilen
- Backupzeitplan, Restoreverfahren im Betrieb und Aufbewahrung

Diese Punkte bleiben offen, bis Anforderungen und IT-Randbedingungen bestätigt sind; es wird keine Produktionsbereitschaft aus einem localhost-Pilot abgeleitet.
