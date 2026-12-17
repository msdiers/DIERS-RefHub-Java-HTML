# DIERS RefHub v0.17.2 – Abnahme des Team-Piloten

Nur synthetische Daten. Kein Produktionsbetrieb. Kein endgültiger Installer. Die Hauptanwendung bleibt v0.16.6, der separate Team-Pilot ist v0.17.2. Python 3 mit Tkinter erforderlich. Für bestehende Pilotdaten vor dem Start Server beenden und SQLite-Datei sichern; Schema 1 wird additiv auf 2 aktualisiert. Für die Abnahme vorzugsweise eine frische Test-DB verwenden.

## 1. Lokaler Zweiclient-Test (Windows)
ZIP vollständig in einen neuen Ordner entpacken; PowerShell in diesem Ordner öffnen.

```powershell
py -3 team_pilot_setup.py --db C:\RefHubPilot172\team.sqlite3
.\Teamserver_starten.bat --db C:\RefHubPilot172\team.sqlite3 serve
```
Setup zeigt UUID und Token für Pilot A und B. Tokens vertraulich halten; nur die UUID an den jeweils anderen Teilnehmer weitergeben. Serverfenster geöffnet lassen. Zwei weitere PowerShell-Fenster:

```powershell
.\Teamclient_starten.bat C:\RefHubPilot172\ClientA
.\Teamclient_starten.bat C:\RefHubPilot172\ClientB
```
Beide mit `http://127.0.0.1:8890`, jeweils eigenem Token, CA leer verbinden. Die Schaltfläche „Meine UUID / My UUID“ zeigt die Benutzerkennung. „Read / Aktualisieren“ aktualisiert die Sammlungsliste und ggf. die ausgewählte Referenzliste; nach einer Freigabe oder Änderung jeweils aktualisieren. Die Aktionen stehen im Dropdown unter der Liste. Nach einer Änderung die Referenzliste erneut lesen.

## 2. Abnahmematrix

| Nr. | Aktion | Erwartung |
|---|---|---|
| 1 | A und B verbinden, jeweils eigene Sammlung lesen | Jeder sieht zunächst nur seine eigene Sammlung. |
| 2 | A wählt eigene Sammlung, Aktion „Leser freigeben“, UUID B eingeben, bestätigen. B aktualisiert und wählt A-Sammlung, erneut lesen. | B sieht A-Sammlung als reader und deren Titel. „Neue Referenz“ und „Titel bearbeiten“ werden für diese Rolle abgewiesen. |
| 3 | A wählt „Bearbeiter freigeben“, UUID B. B aktualisiert, wählt A-Sammlung, legt synthetischen Titel an; A aktualisiert. | B ist editor; A sieht neue Referenz. B darf keine weiteren Nutzer freigeben. |
| 4 | B liest, A liest; beide wählen dieselbe Referenz. A bearbeitet den Titel und bestätigt, B bearbeitet auf Basis seiner noch alten Liste. | Zweite Änderung wird mit HTTP 409 abgewiesen. B muss erneut verbinden und lesen. Keine stille Überschreibung. |
| 5 | A entzieht B die Freigabe. B aktualisiert. | A-Sammlung verschwindet aus B-Liste. B sieht weiterhin die eigene Sammlung. |

## 3. Netzwerkabnahme
Gleiche fünf Schritte über zwei physische Windows-Rechner. Für den Netzwerkbetrieb die TLS-Voraussetzungen in PILOT_v0_17_1.md beachten: IT-freigegebenes isoliertes Netz, Serverzertifikat und Schlüssel im PEM-Format, vertrauenswürdige CA und SAN passend zum tatsächlichen Hostnamen/IP, restriktive Firewall. Beispiel mit Platzhalteradresse:

```powershell
.\Teamserver_starten.bat --db C:\RefHubPilot172\team.sqlite3 serve --bind 192.0.2.10 --port 8890 --cert C:\RefHubPilot172\server.pem --key C:\RefHubPilot172\server-key.pem
```
192.0.2.10 ersetzen. Auf den Clients HTTPS-URL und CA-Pfad eingeben. Keine Zertifikatsprüfung deaktivieren. Nach Test Server stoppen und temporäre Firewallfreigabe entfernen. Falls IT noch nicht bereit ist, lokale Zweiclient-Abnahme durchführen; physische Netzwerkabnahme bleibt offen.

## Grenzen
Eigentümer kann nicht übertragen oder entfernt werden; keine globale Benutzerliste. Freigabe ausschließlich über bestätigte UUID eines bereits angelegten Pilotkontos. Rechteentzug wirkt auf nachfolgende Serveranfragen; bereits gesehene Daten können nicht zurückgerufen werden. Keine automatische Statusüberwachung, keine Offline-Synchronisation, keine dauerhafte Teamdatenkopie im Client, keine produktiven Konten. Keine PDF-/Gruppen-/Bewertungs-/Notiz-/Exportprofil-Freigabe; diese bleiben in der Privatbibliothek. Die Team-UI erlaubt nur synthetische Titelanlage/-änderung; vollständige Bibliotheksintegration und explizite Übernahme bestehender Referenzen folgen. Keine Garantie gegen absichtliche Eingabe privater Inhalte in erlaubte Textfelder. Altbestände werden bei API-Ausgabe projiziert, nicht physisch bereinigt. Windows-UI und Netzwerk nicht in Linux abgenommen.
