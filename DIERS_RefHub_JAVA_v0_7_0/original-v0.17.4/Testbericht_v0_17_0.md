# DIERS RefHub v0.17.0 – Testbericht
**Stand:** 07.12.2026 · **Basis:** v0.16.6 unverändert · **Umgebung:** Linux / Python 3, Node 22.16.0, Pandoc 3.1.11.1. Keine realen Nutzerdaten.

## Tatsächlich durchgeführt
| Testbereich | Ergebnis |
|---|---|
| ZIP-Basis-Hash gegen Übergabemanifest | **PASS** (`13fe209f956a78a16acfed014c2aa8ed957f3817e143b43fb6a7589d1f808579`) |
| Python-Suite als gemeinsamer Lauf | **TIMEOUT** (Lauf hing; keine Gesamtzahl daraus abgeleitet) |
| Python-Suite modulweise mit 18-s-Timeout | **58/58 Module PASS, 263/263 Tests PASS, 0 Skips** |
| JavaScript-Suite modulweise (Node) | **68/68 Skripte PASS** |
| v0.17.0 HTTP-API mit echtem ThreadingHTTPServer auf Loopback | **PASS** (inkl. Auth 401, unsichtbare fremde Collections 404, CRUD/ACL-Rahmen, Revision 409) |
| Migration/private Trennung | **PASS** (byteidentische bestehende SQLite nach Cache-Init; unveränderte Word-ID und Schema-7-DB; separates verifiziertes SQLite-Backup vor Cache-Init) |
| Persistenz und Neustart von TeamStore | **PASS** |
| Concurrent Writes | **PASS** (12 parallele verschiedene Referenzen, 2 konkurrierende Updates derselben Referenz: 200 + 409) |
| Py-Bytecode-Kompilierung | **PASS** (`refhub_team.py`) |
| Echtes Pandoc in bestehenden Integrationstests | **PASS**; Pandoc 3.1.11.1 im PATH, keine Pandoc-Skips |

Die Testzahl 263 umfasst sämtliche Python-Testfälle inklusive 5 neuer v0.17.0-Tests. Die Tests liefen **modulweise**, nicht in einem gemeinsamen Prozess. 58 Testmodule und 68 JavaScript-Skripte wurden nach der finalen Implementierung neu ausgeführt. Der einzige Timeout betraf die erste Gesamt-Suite und ist nicht als bestanden gewertet; deren Module bestanden anschließend alle isoliert.

## Getestete Negativfälle
- Kein Token / unbekanntes Konto; Sammlung eines fremden Kontos weder auflistbar noch lesbar oder beschreibbar.
- Alte Revision wird mit 409 und serverseitiger Revision zurückgewiesen; keine stillschweigende Überschreibung.
- Private Felder an der Top-Level-Grenze werden zurückgewiesen; widersprüchliche ID-Payloads verboten.
- Verbot versehentlichen Einsatzes der privaten Datenbank als Serverdatenbank.

## Nicht abgenommen / ausstehend
- Aktuelle Negativliste ist keine vollständige inhaltliche Schutzprüfung (verschachtelte und frei definierte Metadaten). Keine Veröffentlichung realer privater Bibliotheken zulässig.
- Kein Offline-Sync-Test möglich: Worker, Transport, Reconnect, Replay, Konfliktauflösung und Widerruf fehlen noch.
- Keine realen 2-Windows-Client-, LAN-, VPN-, TLS-/Firewall-, AD-, Mehrbenutzer-Word- und PDF-Autorisierungstests. Keine Betriebssicherheits- oder Lastfreigabe.
- Backup hier ausschließlich der lokalen SQLite-Bibliothek. PDFs/Stile müssen separat gesichert werden; umfassender Server-Backup/Restore folgt laut Plan.
- V0.16.6-Oberfläche und lokaler Betrieb nicht in einem realen Windows-System manuell getestet; bestehende automatisierte Regression ist bestanden.

## Gezielte Anwenderabnahme
**Für 0.17.0 nichts erforderlich.** Provisorische reale Netzwerk-/Windows-Bereitstellung erst bei v0.17.1. Keine persönlichen Daten, Token, IP-Adressen oder Zugangsfreigaben benötigt.

## Benötigte Zusatzdateien
**Nichts erforderlich.** Die vollständige v0.17.0-ZIP enthält die gesamte v0.16.6-Basis und alle neuen Dateien. Lokale Testkonten werden bei Bedarf per CLI synthetisch erstellt.
