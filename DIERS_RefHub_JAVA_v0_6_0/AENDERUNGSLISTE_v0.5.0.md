# Änderungsliste – DIERS RefHub PWA v0.5.0

## Teamserver und Zugriff

- Eigenständige v0.5.0-Arbeitskopie; frühere Versionen und Originalsnapshot bleiben unverändert.
- `team_server.py` liefert PWA und Team-API same-origin aus und ergänzt Benutzer-/Token-CLI, TLS-Pflicht für Nicht-Loopback, statische Datei-Allowlist, Sicherheitsheader und konsistentes SQLite-Backup.
- Team-Sammlungen und Rollen Owner/Editor/Reader unterstützen explizite Mitgliedschaften und serverseitige ACL-Prüfung. Widerruf von Mitgliedschaft und Benutzer-Tokens ist verfügbar.
- Teamreferenzen unterstützen `ref-...`-IDs, Revisionen, Idempotenz, Konfliktantworten und Änderungsverlauf.
- UI und IndexedDB-Adapter enthalten Team-Anmeldung, Sammlungen, Mitgliederverwaltung, explizite Referenzfreigabe, Offline-Outbox, Sync-Status und Konfliktauflösung.
- Die Teamprojektion sendet nur ausgewählte bibliografische Felder. Private Notizen, Tags, Bewertungen und PDFs werden nicht automatisch freigegeben.

## Cache- und Sicherheitskorrekturen

- Service-Worker-GET-Cache schließt `/v1/` vollständig aus. Authentifizierte Teamantworten gelangen nicht in den statischen App-Cache.
- Cacheversion enthält den normalisierten Service-Worker-Quelltext, sodass ein Cache-Policy-Update alte Einträge entfernt.
- Health-Endpunkt weist v0.5.0 aus; Offline-Hinweis nennt korrekt den Token-Prüfwert statt eines Kennworts.

## Verifikation und offene Grenzen

- Serverintegrationstests decken Authentifizierung, Rollen/ACL, private Feldablehnung, Revisionen, idempotenten Retry, Konflikt, Audit, Entzug, statische Datei-Allowlist, TLS-Konfiguration, Health und SQLite-Backup ab.
- Browserprüfung deckte das veraltete `/v1/state`-Cache-Ergebnis auf. Nach Cache-Policy- und Versionierungsfix wurde der alte Cache entfernt; der Browser lud die Team-Sammlung anschließend korrekt.
- Ein vollständiger Offline-/Reconnect-Test mit mehreren Browserprofilen, vollständiger Konflikt-/Widerrufsablauf und UI-End-to-End-Freigabe einer privaten Referenz bleiben offen.
- Gemeinsame PDFs/CSL-Stile/klinische Daten, AD-/SSO, Produktions-TLS, Lasttests, Windows-Installer und automatische Backup-Rotation sind nicht Teil dieses Releases.
