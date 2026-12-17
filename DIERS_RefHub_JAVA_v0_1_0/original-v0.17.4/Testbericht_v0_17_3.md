# DIERS RefHub v0.17.3 – Testbericht

## Tatsächlich ausgeführte automatisierte Tests
Umgebung: Linux, Python unittest modulweise, Node.js für JS-Skripte, vier parallele Modulprozesse, Timeout 60 s je Modul. Vollständiges Protokoll: `Regression_v0_17_3.json`. Separater GUI-Test unter Xvfb: `GUI_v0_17_3.log`.

| Bereich | Ergebnis |
|---|---|
| Python-Testmodule | 61/61 erfolgreich |
| Python-Einzeltests | 285/285 bestanden |
| JavaScript-Testskripte | 68/68 erfolgreich |
| Team-Tests (in Python-Summe enthalten) | 27/27 bestanden, davon 13 neu |
| Separater GUI-Interaktionstest | 4/4 Szenarien bestanden |
| Fehler, Timeouts, übersprungene Tests | 0 |

Die abschließende Regression wurde nach den Änderungen an Server, Client und Sync-Modul ausgeführt. Der bestehende Migrationsassert in `test_team_0172.py` wurde wegen der beabsichtigten Schemaerweiterung von Version 2 auf 3 angepasst; die übrigen bisherigen Prüfkriterien bleiben unverändert. Eine zusätzliche Migration aus einem tatsächlich nach Schema 2 aufgebauten Tabellenstand (ohne Tombstone-Spalte und Quittungstabelle) wurde getestet.

## Neu geprüfte Funktionen (13 Python-Integrationstests)
- Lokale persistente Änderungen, erneutes Öffnen des Caches, Konflikt und explizite Übernahme der lokalen Version.
- Rechteentzug: lokale Daten entfernt, ausstehender Payload verworfen und blockierte Meldung hinterlegt.
- Simulierter Netzausfall und anschließende Synchronisation über echten HTTP-Server.
- Cache-Identitätstrennung und Reader-Schreibschutz.
- Verlorene Antwort nach realem erfolgreichen PUT, anschließend weiterer Schreibvorgang eines anderen Nutzers: Retry mit derselben UUID ohne zusätzliche Revision/Audit-Zeile; neuerer Serverstand erhalten.
- Wiederholte UUID mit identischem bzw. abweichendem Payload; ACL-Prüfung auch bei Retry nach Rechteentzug.
- Löschung/Bearbeitung mit veralteter Revision: Konflikt, Server behalten, revisionierte Löschung, spätere veraltete Bearbeitung abgewiesen, Reader-Löschung verboten.
- Reale Serverabschaltung und Wiederstart am gleichen Port: Offline-Neuanmeldung mit vorherigem Token, persistente Warteschlange, falscher Token abgewiesen, kein Klartexttoken in Cache-Datei gefunden, automatisierbarer Reconnect-Sync.
- Kein Offline-Fallback bei simuliertem Zertifikatsfehler; HTTP-401 nach Tokenentzug invalidiert Cache und Verifier; erneute Offline-Anmeldung verweigert.
- Rechteentzug wird schon nach gelesener Mitgliedschaft wirksam, auch wenn danach eine andere Referenzabfrage wegen Verbindungsfehler scheitert.
- Rückstufung auf Reader: offene Schreibänderung blockiert, Lesedaten erhalten.
- Migration Schema 2 → 3 mit Erhalt der Referenz.
- Ungültiger Schreibpayload bleibt als fehlgeschlagene Operation sichtbar; keine zusätzliche Serverrevision.

## GUI-Interaktion (Linux, echte Tkinter-Widgets, echte HTTP-Anfragen)
Der Test steuert tatsächliche Widgets per Tkinter-Events/Buttons; Eingaben und Bestätigungen in modalen Dialogen werden programmatisch eingespeist. Kein physischer Maus-/Tastaturtest und keine Windows-Abnahme. Vier Szenarien:
1. Listbox-Auswahl beim Fokuswechsel erhalten; Titelbearbeitung über Dropdown und neuen direkten Button, jeweils mit Speicherung am Server.
2. Zweites unabhängiges Konto ändert dieselbe Referenz; stale GUI-Bearbeitung erzeugt sichtbaren Konflikt, Server bleibt unverändert; Entscheidung „Server behalten“ beseitigt Konflikt.
3. Echter Serverstopp; Heartbeat erkennt Offline-Zustand, GUI-Änderung lokal gespeichert, Serverneustart automatisch erkannt und Warteschlange übertragen.
4. Löschung über GUI nach Bestätigung, Liste und Serveransicht ohne gelöschte Referenz.

## Bestehende Regression
Alle vorherigen Python-/JavaScript-Module bestanden, einschließlich ACL, TLS mit gültigem Zertifikat und Ablehnung unzulässiger Zertifikate, Migration der privaten Bibliothek ohne Veränderung, parallele Server-Schreibzugriffe, Word-/Pandoc-Funktionen. Die Programmdateien der eingefrorenen Hauptanwendung und Word-Integration sind im Release unverändert; die automatisierte Regression ersetzt keine native Windows-Word-/Netzwerkabnahme.

## Windows-Abnahmestand und Grenzen
V0.17.2: Tests 1, 2, 3 und 5 vom Anwender bestanden; Test 4 fehlgeschlagen (Titelbearbeitungsaktion ohne Reaktion; Konflikterkennung in Windows-UI deshalb nicht abgenommen). V0.17.3: zwei gebündelte Nachtests in `PILOT_v0_17_3.md` – Bearbeitung/Konflikt und Offline/Neustart/Sync. Kein Wiederholen der vier bestandenen manuellen Tests erforderlich. Nicht durchgeführt: native Windows-GUI und Batch-Starts, zwei physische Windows-Rechner/TLS im Unternehmensnetz, Last-/Stresstest, vollständiger Produktiv-Sicherheits-/Backup-/Restore-Test. Offline-Zugriff setzt zuvor bestätigte Berechtigung und erneute Token-Eingabe voraus. Cache nicht verschlüsselt, kein sicheres Löschen fremder Kopien; keine produktive Freigabe. COL-07/08/10 im synthetischen Pilotkontext funktional geprüft, noch keine vollständige Lastenheftabnahme im regulären RefHub-Kontext. Bewusst weiterhin getrennte Pilotoberfläche; PDF-, CSL-/Word-Teamkontext, Übernahme privater Referenzen, vollständige Metadatenmaske sowie produktive Authentifizierung und Skalierung offen.
