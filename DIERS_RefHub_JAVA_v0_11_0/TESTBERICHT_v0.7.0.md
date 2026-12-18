# Testbericht – DIERS RefHub PWA v0.7.0

## Ergebnis

Die gezielten Server-, Browser- und Buildprüfungen für die explizite Team-PDF-Freigabe sind erfolgreich. v0.7.0 bleibt ein Pilot-/Entwicklungsstand und ist keine Produktions- oder Sicherheitsfreigabe.

## Automatisierte Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `py -3.11 build_pwa.py` | Erfolgreich; PWA-Ausgabe zeigt v0.7.0 |
| `py -3.11 -m unittest discover -s tests -p 'test_*.py' -v` | 9 Tests bestanden (4 Migration, 5 Teamserver) |
| `py -3.11 -m py_compile team_server.py build_pwa.py tools\generate_parity_matrix.py tools\package_release.py tests\test_team_server.py tests\test_migration_export.py` | Erfolgreich |
| `py -3.11 tools\generate_parity_matrix.py` | Erfolgreich; 71 Anforderungen erfasst |
| Release-ZIP | 342 Einträge; alle 341 SHA-256-Manifestwerte unabhängig verifiziert |
| Team-PDF-API-Tests | Authentifizierung, Sammlungsmitgliedschaft, Leser-/Bearbeiterrechte, ungültige PDF-/Digest-Daten, Deduplizierung, Download, Audit und Bereinigung bei Referenzlöschung geprüft |
| Backup-Test | SQLite-Backup ist konsistent; synthetische PDF-Bytes in `team_assets` stimmen nach dem Backup bytegenau |
| `GET /v1/health` | HTTP 200; Version `0.7.0`; Antwort ohne Cache |

Ein normaler Aufruf von `unittest discover` ohne `-s tests` findet in dieser Repositorystruktur keine Tests. Deshalb wurde die explizite Tests-Verzeichnis-Variante ausgeführt.

## Browser-E2E

Auf `http://127.0.0.1:8897/` mit isolierter SQLite-Testdatenbank und synthetischen Konten:

- Eine private Referenz mit PDF wurde lokal angelegt. Nach Freigabe nur der Referenz zeigte die Teamansicht weiterhin **keine freigegebenen PDFs**.
- Erst nach Auswahl genau dieses privaten Anhangs und Bestätigung erschien die Teamkopie. Der Upload betraf nicht die lokale Originaldatei.
- Der Owner konnte die Teamkopie entfernen. Danach war die lokale Anlage weiterhin im IndexedDB-Anhangbestand vorhanden. Für den Leserzugriff wurde dieselbe Anlage anschließend erneut explizit geteilt.
- Ein eingeladenes Leser-Konto sah eine Download-Aktion, aber keine Upload- oder Entfernen-Aktion. Der Download lieferte einen `application/pdf`-Blob mit 346 Bytes und der erwarteten `%PDF-1.4`-Signatur.
- Nach den Team-Anfragen enthielt der Service-Worker-Cache ausschließlich statische App-Dateien; `/v1/`-Antworten und Team-PDFs waren nicht darin.

Die PDF-Datei war ein synthetisches, einseitiges Fixture und keine reale Literatur-PDF. Die integrierte Browserumgebung erlaubte die Prüfung des erzeugten Download-Blobs; das Speichern über einen nativen Betriebssystem-Download-Dialog wurde nicht separat bestätigt.

## Nicht abgenommen

- Einzelne PDF-Rechte folgen der Sammlungsmitgliedschaft. Eine zusätzliche ACL, mit der ein einzelner Leser innerhalb derselben Sammlung vom PDF-Download ausgeschlossen würde, ist nicht umgesetzt.
- Vollständiger Offline-/Reconnect- und Zweiclient-Konfliktablauf, Revocation mit Cache-Purge-E2E, 8-MiB-Grenzfall und große Uploads wurden nicht in diesem Lauf geprüft.
- Unternehmensidentität/SSO, produktive TLS- und Deploymentvorgaben, Lastziele, geplante Backup-/Restore-Verfahren und Sicherheits-/Betriebsfreigabe bleiben offen.
