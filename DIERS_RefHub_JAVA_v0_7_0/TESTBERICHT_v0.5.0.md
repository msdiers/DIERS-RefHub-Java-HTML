# Testbericht – DIERS RefHub PWA v0.5.0

## Umgebung und Testdaten

- Windows, Python 3.11, lokaler Browsertest gegen `127.0.0.1`
- Ausschließlich synthetische Teambenutzer, Sammlungen und Bibliografiedaten
- Kein Produktionsserver, internes Netz, Unternehmenszertifikat oder produktiver Bearer-Token verwendet

## Build und automatisierte Tests

Ausgeführt:

```powershell
py -3.11 build_pwa.py
py -3.11 -m unittest discover -s tests -p 'test_*.py' -v
py -3.11 -m py_compile team_server.py build_pwa.py tools\generate_parity_matrix.py tools\package_release.py tests\test_team_server.py
```

| Prüfung | Ergebnis |
|---|---:|
| PWA-Build aus Originaloberfläche | bestanden |
| Python-Unittests, Migration und Teamserver | 8/8 bestanden |
| Python-Kompilierungsprüfung | bestanden |

Die Teamservertests prüfen unauthentifizierten Zugriff, Owner/Editor/Reader-Rechte, Leser-Schreibschutz, Ablehnung privater Felder, `ref-...`-IDs, Revisionen, idempotenten Retry, Versionskonflikt, Änderungsverlauf, Mitgliedschafts-/Tokenwiderruf, Health-/No-store-Header, statische Datei-Allowlist, TLS-Anforderung bei Nicht-Loopback sowie konsistentes SQLite-Backup und Integrität.

## Browserprüfung des Service-Worker-Fehlers

Der erste E2E-Lauf zeigte, dass nach dem Anlegen einer synthetischen Sammlung ein gecachtes leeres `/v1/state` angezeigt wurde. Der ursprüngliche Service Worker schloss `/api/`, nicht aber `/v1/`, aus. Das war sowohl ein Aktualitäts- als auch ein Vertraulichkeitsfehler für authentifizierte API-Antworten.

Nach Fix und Rebuild:

- `/v1/` wurde im Service Worker explizit vom GET-Cache ausgeschlossen.
- Der Cache-Identifier wurde um den normalisierten Service-Worker-Quelltext erweitert.
- Das Aktualisieren der Registrierung löschte den alten Cache mit der API-Antwort; anschließend war `/v1/state` nicht im Cache vorhanden.
- Der synthetische Browser-Login lieferte den aktuellen Serverzustand; die vorher erstellte Sammlung erschien in der Teamansicht.
- PWA-Version und Token-Prüfwert-Hinweis wurden im Browser angezeigt.

## Nicht ausgeführte Abnahmen

- vollständiger Offline-Outbox-/Reconnect-Zyklus inklusive Browserneustart
- Konfliktauflösung zwischen zwei unabhängigen Browserprofilen
- UI-End-to-End-Freigabe einer zuvor privaten Referenz und Prüfung sämtlicher privater Felder in Serverdaten
- Widerruf mit lokalem Cache-Purge in einem getrennten Client
- LAN/TLS mit echtem IT-Zertifikat, AD/SSO, parallele Last, Crash-/Netzfehlerinjektion und betrieblicher Restore
- PDF-/CSL-/klinische Teamfreigabe; diese Funktionen sind nicht implementiert

## Ergebnis und Einsatzgrenze

Build und vorhandene Tests bestehen. Die Browserprüfung bestätigt die Behebung des gefundenen `/v1/`-Cachefehlers, ist aber keine vollständige Abnahme des Team-Syncs. v0.5.0 bleibt ein Entwicklungs-/Pilotstand mit administrativ verwalteten Bearer-Tokens, unverschlüsselten lokalen Browserdaten und nicht rückholbaren Offlinekopien. Produktionsnutzung erfordert noch offene Architektur-, IT-, Last- und Sicherheitsentscheidungen.
