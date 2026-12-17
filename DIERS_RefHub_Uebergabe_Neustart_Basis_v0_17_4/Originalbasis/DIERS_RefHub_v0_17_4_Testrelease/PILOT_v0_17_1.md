# DIERS RefHub v0.17.1 – provisorischer Team-Pilot

Nur synthetische Daten, kein Produktionsbetrieb. Kein endgültiger Installer, keine Änderungen an der privaten Bibliothek oder Word-Integration. Python 3 mit Tkinter erforderlich. Der separate Team-Client ist bewusst nur lesend; keine Freigabe privater Daten, kein Offline-Cache mit Teamdaten. Status wird bei Verbindungsversuch und Aktualisierung geprüft, nicht kontinuierlich. Zugangstokens werden nur im Prozess gehalten, nicht in Profilkonfiguration oder Log gespeichert. Server-Tokens haben noch keine Ablaufzeit/Rotation; nur Pilotkonten verwenden.

## Lokaler Windows-Test (PowerShell im entpackten Release)

```powershell
py -3 team_pilot_setup.py --db C:\RefHubPilot\team.sqlite3
.\Teamserver_starten.bat --db C:\RefHubPilot\team.sqlite3 serve
```

Das Setup bricht bei existierender DB ab und zeigt zwei separate Tokens einmalig. Nicht weitergeben oder in Logs kopieren. Serverfenster offen lassen. In zwei weiteren Fenstern:

```powershell
.\Teamclient_starten.bat C:\RefHubPilot\ClientA
.\Teamclient_starten.bat C:\RefHubPilot\ClientB
```

In beiden Clients `http://127.0.0.1:8890`, jeweils eigenen Token, CA leer. Connect, Sammlung auswählen, Read. A sieht nur Pilot A, B nur Pilot B. Falscher Token darf nicht verbinden. Nach Serverstopp und Read muss ein Fehler angezeigt und die Liste geleert werden. Nach Neustart erneut verbinden. Die Clientprofile speichern ausschließlich URL, CA-Pfad und Ereignislog; keine Referenzen oder Tokens. Der private RefHub startet weiterhin separat über RefHub_starten.bat.

## Netzwerk-Pilot (nur IT-freigegebenes isoliertes Netz)

IT muss ein gültiges Serverzertifikat (PEM) samt privatem Schlüssel bereitstellen, SAN passend zu dem DNS-Namen bzw. der IP in der Client-URL, und die vertrauenswürdige CA-Kette bereitstellen. Schlüssel ausschließlich auf Server mit geeigneten Dateirechten. Keine Zertifikatsprüfung deaktivieren. Server-IP und Port nur für autorisierte Testgeräte in Firewall freigeben. Kein SMB-Datenbankzugriff, kein Internetzugriff. Serverstart z. B.:

```powershell
.\Teamserver_starten.bat --db C:\RefHubPilot\team.sqlite3 serve --bind 192.0.2.10 --port 8890 --cert C:\RefHubPilot\server.pem --key C:\RefHubPilot\server-key.pem
```

192.0.2.10 ist eine Dokumentationsadresse und muss durch die tatsächliche Server-IP ersetzt werden. Auf jedem Rechner ein eigenes Clientprofil starten, HTTPS-URL mit zertifiziertem Hostnamen/IP und CA-Dateipfad eingeben. Dieselben Prüfungen wie lokal. Serverlog erscheint im Konsolenfenster (optional durch IT in geschützte Datei umleiten); Clientlog liegt in seinem Profil. Keine echte Literatur oder klinische Daten verwenden. Server stoppen und Pilot-Firewallregel entfernen, wenn nicht getestet wird. Kein Hintergrunddienst eingerichtet.

## Grenzen

Noch keine Freigabe für gemeinsame Sammlungen durch Benutzer, kein Schreiben über die Client-Oberfläche, keine automatische Statusüberwachung, keine Offline-Synchronisation, keine Team-PDFs, kein Word-Teamzugriff. Die bisherige PUT-API bleibt ein Entwicklungsendpunkt; nur synthetische Daten. Keine produktive Netzfreigabe. Die Windows-/Netzwerkabnahme ist nicht durch Linux-Tests ersetzbar.
