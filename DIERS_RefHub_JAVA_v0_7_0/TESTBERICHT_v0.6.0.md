# Testbericht – DIERS RefHub PWA v0.6.0

## Ergebnis

Die gezielten Build-, Python- und Browserprüfungen für den PDF-ZIP-Export sind erfolgreich. v0.6.0 bleibt dennoch ein Pilot-/Entwicklungsstand; die noch offenen Teamserver-, IT-, Betriebs- und Produktabnahmen sind nicht Teil dieser Prüfung.

## Automatisierte Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `py -3.11 build_pwa.py` | Erfolgreich; `index.html`, UI-Core und Service Worker neu generiert |
| `py -3.11 -m unittest discover -s tests -p 'test_*.py' -v` | 8 Tests bestanden |
| `py -3.11 -m py_compile team_server.py build_pwa.py tools\generate_parity_matrix.py tools\package_release.py tests\test_team_server.py` | Erfolgreich |
| `py -3.11 tools\generate_parity_matrix.py` | Erfolgreich; 71 Anforderungen erfasst |
| `GET /v1/health` | HTTP 200; Version `0.6.0`; Antwort ohne Cache |
| Release-ZIP | 339 Einträge; ZIP-Integrität und alle 338 Manifest-Prüfsummen unabhängig verifiziert |

## Browser-E2E: PDF-Sammel-Export

Auf einem frischen lokalen Origin wurden synthetische Bibliotheksdaten und PDF-Anhänge angelegt: zwei PDF-Anhänge mit gleichem Dateinamen für eine Referenz, ein PDF für eine zweite markierte Referenz, eine markierte Referenz ohne PDF und eine nicht markierte Referenz mit PDF.

- Ohne Auswahl ist der ZIP-Button verborgen; nach Auswahl erscheint er; nach Aufheben der Auswahl verschwindet er wieder.
- Der Export für die drei markierten Referenzen erzeugte einen 590-Byte-Blob des Typs `application/zip` mit genau drei Einträgen. Die doppelten Dateinamen wurden eindeutig nummeriert.
- Die nicht markierte Referenz und die markierte Referenz ohne PDF fehlten erwartungsgemäß im Archiv. Die drei enthaltenen synthetischen Inhalte stimmten bytegenau mit den Testanhängen überein.
- ZIP-Enddatensatz, lokaler Header und zentrales Verzeichnis wurden geprüft; für jeden Eintrag stimmte die unabhängig berechnete CRC32-Prüfsumme.
- Der Export änderte weder die Bibliotheksrevision (`2` vor/nach dem Export) noch die Referenzzahl. Er verwendet den lokalen IndexedDB-Anhangspeicher.
- Bei alleiniger Auswahl einer Referenz ohne PDF erschien die erwartete Fehlermeldung; es wurde kein ZIP-Blob erzeugt und die Bibliotheksrevision blieb unverändert.

**Einschränkung:** Die integrierte Browser-Testumgebung stellte für den Klick keinen Playwright-Download-Event bereit. Der erzeugte ZIP-Blob, sein Inhalt und der Klickpfad bis zum Programmklick auf den Download-Anker wurden geprüft; das Speichern der Datei über den nativen Browser-Download-Dialog konnte in dieser Umgebung nicht separat bestätigt werden. Die Test-PDFs waren synthetische, signaturgültige Fixtures und keine fachlich gerenderten Literatur-PDFs.

## Nicht abgenommen

- Vollständiger Offline-/Reconnect- und Zweiclient-Konfliktablauf im Browser.
- Native Download-Bestätigung außerhalb der integrierten Browser-Testumgebung sowie Abnahme mit realen PDF-Dateien und sehr großen Archiven.
- Unternehmensidentität/SSO, produktive TLS- und Deploymentvorgaben, Lastziele, geplante Backups/Wiederherstellung und Betriebsfreigabe.
- Gemeinsame Team-PDFs, klinische Teamdaten, CSL-Stile und Word-Integration.
