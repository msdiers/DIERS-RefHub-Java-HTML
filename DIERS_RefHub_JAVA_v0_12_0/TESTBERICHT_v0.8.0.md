# Testbericht – DIERS RefHub PWA v0.8.0

## Ergebnis

Die gezielten Build-, Python-, Server- und Browserprüfungen für per-PDF-Leserrechte sind erfolgreich. v0.8.0 bleibt ein Pilot-/Entwicklungsstand, keine Produktions- oder Sicherheitsfreigabe.

## Automatisierte Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `py -3.11 build_pwa.py` | Erfolgreich; erzeugte PWA zeigt v0.8.0 |
| `py -3.11 -m unittest discover -s tests -p 'test_*.py' -v` | 9 Tests bestanden |
| `py -3.11 -m py_compile team_server.py build_pwa.py tools\generate_parity_matrix.py tools\package_release.py tests\test_team_server.py tests\test_migration_export.py` | Erfolgreich |
| Team-PDF-ACL-Tests | Leserzugriff erlaubt/gesperrt, direkter GET, Schreibschutz, Audit, Legacy-Default und ACL im Backup abgedeckt |
| `GET /v1/health` | HTTP 200; API-Version 0.8.0 und Feature `team_pdf_reader_permissions` |

## Browser-E2E

Auf `http://127.0.0.1:8898/` mit isolierter SQLite-Testdatenbank und synthetischer PDF:

- Owner teilte die PDF mit deaktiviertem Leserzugriff; die UI bestätigte die explizite Übertragung und zeigte die ACL deaktiviert.
- Der angemeldete Leser sah die Teamreferenz, aber keine PDF und keine Download-Aktion.
- Owner gewährte danach Leserzugriff. Nach Synchronisation wurde die PDF für den Leser sichtbar; die Download-Aktion wurde ausgeführt und die UI bestätigte den Start.
- Nach erneutem Entzug und Synchronisation verschwanden PDF und Download-Aktion für den Leser. Die UI zeigte „Für dich sind keine PDFs dieser Teamreferenz freigegeben.“
- Die API-Tests prüfen zusätzlich, dass der direkte, gesperrte Dateiabruf keinen Dateiinhalt herausgibt. Die Browserumgebung bestätigte das Starten des Downloads, aber nicht separat das Speichern über einen nativen Betriebssystemdialog.

## Nicht abgenommen

- Die ACL ist rollenbasiert pro Datei; individuelle Ausnahmen für einzelne Leser gibt es nicht.
- Bereits heruntergeladene oder offline kopierte Dateien lassen sich nicht durch Rechteentzug zurückrufen.
- Vollständiger Offline-/Reconnect- und Zweiclient-Konfliktablauf, Revocation mit Cache-Purge, Lastziele, Unternehmensidentität/SSO, produktive TLS-/Deployment- und Backup-/Restoreverfahren sowie Sicherheits-/Betriebsfreigabe bleiben offen.
