# DIERS RefHub v0.17.4 – Testbericht

## Tatsächlich ausgeführt
Linux, Python unittest je Modul (62 Python-Testmodule), Node.js (68 JavaScript-Testskripte), acht parallele Modulprozesse, Timeout 90 s je Modul. Vollständiges Protokoll `Regression_v0_17_4.json`. Zwei zusätzliche GUI-Läufe unter Xvfb (`GUI_v0_17_4_Regression.log`, `GUI_v0_17_4_Zweiclient.log`).

| Bereich | Ergebnis |
|---|---|
| Python-Testmodule | 62/62 |
| Python-Einzeltests | 297/297 |
| JavaScript-Skripte | 68/68 |
| Team-Integrationstests (in Python-Summe enthalten) | 39/39, davon 12 neu |
| Fehler, Timeouts, übersprungene Tests | 0 |
| GUI-Szenarien | 10/10 (5 bisherige und 5 neue) |

## Neue Tests – test_team_0174.py
- Revisionsprüfung innerhalb unveränderter Sammlung: kein unnötiger Referenzabruf bei unverändertem Zustand; Änderung, Neuanlage, Löschung automatisch erkannt.
- Rechteprüfung des Sammlungszustands, automatische Rollenänderung und Rechteentzug.
- Separate, idempotente PDF-Freigabe; Reader-Lesen, Reader-Schreibschutz, Direktzugriffe ohne Token bzw. fremdes Konto oder falsche Referenz gesperrt.
- Dateiname, Hash, Payload, PDF-Format, Dateigröße; Editor-Freigabe/Entzug.
- PDF-Offline-Cache über realen Serverstopp und erneute Client-Anmeldung hinweg; falsches Konto abgewiesen; Cache-Purge nach Wiederverbindung und Rechteentzug.
- PDF-Entzug ohne Änderung der Referenzrevision, Purge per Heartbeat; Löschung einer Referenz räumt Anhänge auf; Audit-Historie.
- Entfernung entzogener Cache-Daten auch bei weiterem Netzwerkfehler.
- Tokenentzug und Cache-Isolation.
- Gemeinsame CSL-Stile mit stabilen Hash-IDs, neue Version ohne Überschreiben, Reader-/Drittzugriff, ungültige CSL-Dateien.
- Tatsächliche lokale Word-HTTP-API: Bindung, ACL, falsche Dokumentbibliothek, Origin-/Host-Prüfung, verweigerte Referenzen nach Rechteentzug.
- Tatsächliches Pandoc/citeproc-Rendering eines gemeinsamen CSL-Stils, Vergleich mit APA, dynamische Metadatenänderung, Formatierungs-Runs, Offline-Fehler ohne Dokumentänderung im API-Vertrag.
- Migration eines Schemas 3 auf 4, unveränderte private Testdatei, Ablehnung neuerer unbekannter DB-Schemas.

## GUI-Tests
1. Bestehende Szenarien: Dropdown und Titelbearbeitung; veraltete Bearbeitung mit automatischem Konfliktdialog; exakte Reproduktion des früheren popdown-KeyErrors und funktionierender Heartbeat; Offline-Änderung und Reconnect; bestätigte Löschung.
2. Zwei getrennte Tkinter-Prozesse gegen echten HTTP-Server: Online-Änderung von B erscheint ohne Read-Klick in A, markierte Referenz bleibt ausgewählt; explizite PDF-Freigabe durch A, Reader B kann cachen aber nicht schreiben; PDF im Cache bei gestopptem Server sichtbar; B überträgt Offline-Änderung nach Reconnect und A übernimmt diese ohne manuellen Trigger; automatische Entfernung der Sammlung nach Rechteentzug.

Widget-Aktionen automatisiert, Datei- und Bestätigungsdialoge mit programmierten Eingaben. Kein nativer Windows-Test und kein Start eines tatsächlichen Word-Prozesses oder externen PDF-Viewers; die Word-Schnittstelle wurde über reale HTTP-Anfragen und Pandoc geprüft. Der tatsächliche COM-/Word-Workflow muss auf Windows abgenommen werden. TLS-, ACL-, Konflikt-, Wiederverbindungs- und bisherige Word-/Pandoc-Regressionstests bestanden.

## Manuelle Abnahme
1. Automatisches Aktualisieren beider Windows-Clients (Online und nach Reconnect).
2. PDF-Freigabe, Reader-Zugriff, Offline-Bereitstellung, Öffnen im Standardviewer und Entzug.
3. CSL-Freigabe und tatsächliches Word-Zitieren, Stilwechsel und Aktualisierung in neuem synthetischen Testdokument, einschließlich Bindungsprüfung.

Die zehn bereits bestandenen Kriterien aus v0.17.3.1 müssen bei unverändertem Verhalten nicht erneut separat manuell abgenommen werden. Anleitung in `PILOT_v0_17_4.md`.

## Grenzen
Nur synthetischer Pilotbetrieb, keine Produktivfreigabe. Physisches Unternehmensnetz, native Windows-/Word-/Viewer-Bedienung, endgültiger Installer, vollständige Backup-/Restore-/Belastungs- und Sicherheitsprüfung noch nicht durchgeführt. Team-Cache unverschlüsselt, keine Rückrufgarantie für externe Kopien. Die Word-Schnittstelle ist online-only und auf eine ausgewählte Team-Sammlung begrenzt; private RefHub-Hauptanwendung muss dafür geschlossen sein. Die Begrenzung auf 8 MiB/PDF ist eine Pilotentscheidung. Die reguläre Hauptoberfläche bleibt unverändert.
