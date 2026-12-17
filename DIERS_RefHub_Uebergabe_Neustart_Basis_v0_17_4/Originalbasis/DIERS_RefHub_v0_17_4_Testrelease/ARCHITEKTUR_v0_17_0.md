# DIERS RefHub 0.17.0 – Architekturstand

## Isolation und Migration
- Einzelplatz-App bleibt unverändert (`refhub_local.py`, SQLite-Schema 7, Word-Bibliotheks-ID und lokale PDFs/Stile).
- Neue getrennte Dateien: `RefHub_team_cache.sqlite3` pro Client sowie `team.sqlite3` am Server. Neue Teamdatenbank wird **leer** angelegt: keinerlei implizite Übernahme/Freigabe/Veröffentlichung privater Referenzen, Bewertungsprojekte, Notizen, Gruppen, PDFs oder CSL-Stile.
- `init_local_team_cache()` ist idempotent und ändert die existierende Einzelplatz-Datenbank nicht. Die Team-UUID ist eine eigene Namespace-Identität; lokale Referenz-UUIDs behalten ihre Werte. Keine automatische Dubletten-Zusammenführung.
- Bestehende Benutzerdaten müssen vor späterer produktiver Übertragung vollständig gesichert werden. Ein Team-Upload benötigt einen expliziten Selektions- und Sanitization-Dialog (0.17.2); kein automatischer Publish.

## Serverprototyp
- Eigenständige Python-Standardbibliothek, SQLite **nur lokal am Server** (niemals SMB-Shared-SQLite), Fremdschlüssel und DB-Transaktionen.
- Loopback `127.0.0.1:8890` ausschließlich zum Entwickeln/Testen, keine Intranet-Freigabe und kein TLS/AD/VPN-Deployment in 0.17.0.
- Server-Tokens per `create-user`, nur SHA-256-Hash in DB; Tokens am CLI nur einmal gezeigt. Dieses Modell ist ausdrücklich noch **keine produktionsreife Authentifizierung** (Tokenrotation, Lebensdauer, Sperre, TLS, sichere Client-Speicherung fehlen).
- `GET /v1/health` (ohne Nutzdaten), `GET /v1/collections`, `GET /v1/collections/{id}/references`, `PUT /v1/collections/{id}/references/{ref_uuid}`.
- Rollen/ACL-Datenmodell vorbereitet; ohne explizite spätere Freigaben nur Eigentümer. Unberechtigte Sammlung ist nicht auffindbar. Bibliografischer Payload wird auf eine erste Negativliste privater Felder geprüft – **keine abschließende Declassification** und nicht für produktives Sharing freigegeben.
- Optimistische `expected_revision`, HTTP 409 inklusive aktueller Revision/Serverdaten, Audit-Einträge auf Datensatzebene. Kein stilles Überschreiben konkurrierender Änderungen.

## Offline- und Weiterentwicklung
- Client-Schema hält getrennten Team-Cache, persistente Outbox und Konflikttabelle vor; es gibt **noch keinen Sync-Worker und keine UI**, daher COL-07/08 nicht abgenommen.
- Später: 0.17.1 Client/Server-Transport und provisorisches Windows-Deployment; 0.17.2 explizite Freigaben/ACL und vollständige Trennung von Bewertungs-/Anhangskontexten; 0.17.3 Queue, Idempotenz, Konfliktauflösung und Widerruf; 0.17.4 PDF/Word; 0.17.5 Backup-/Störtests.
- Bisherige lokale Word-COM-Endpunkte bleiben lokal; sie werden **nicht** zum Teamserver durchgeroutet.

## Risiko und Betrieb
- Serverbetrieb und Datenhaltung derzeit nur Entwicklungsprototyp. Nicht am LAN-Interface binden, keine echten Daten einspeisen. HTTP unverschlüsselt, daher nur lokale Tests mit synthetischen Datensätzen.
- Keine Entscheidungen über endgültige Desktop-Hülle oder finalen Installer getroffen.

## Reproduzierbare Entwickler-Inbetriebnahme (nur lokal, synthetische Daten)

```powershell
python refhub_team.py --db .\team_dev.sqlite3 create-user TestOwner
# user_id und einmaliges Token notieren; ausschließlich Testumgebung
python refhub_team.py --db .\team_dev.sqlite3 create-collection <user_id> TestTeam
python refhub_team.py --db .\team_dev.sqlite3 serve --port 8890
```

Für eine **explizit gewählte** bestehende lokale Testbibliothek (nur nach Bestätigung einer eigenen Sicherung aller PDFs und Stile):

```powershell
python -c "from refhub_team import prepare_local_migration; print(prepare_local_migration(r'C:\PFAD\ZUR\TESTBIBLIOTHEK'))"
```

Die Routine legt erst nach Integritätsprüfung ein konsistentes SQLite-Backup im Unterordner `Backups` an, erstellt dann die leere Team-Cache-DB. Sie veröffentlicht keine Referenzen und verändert das lokale SQLite-Schema 7 nicht. Für den Produktivbetrieb **nicht** nutzen. Rechtekontrolle erfolgt aktuell nur für synthetische, unabhängig angelegte Teamdaten. Eine offline editierbare Benutzeroberfläche ist noch nicht angebunden.
