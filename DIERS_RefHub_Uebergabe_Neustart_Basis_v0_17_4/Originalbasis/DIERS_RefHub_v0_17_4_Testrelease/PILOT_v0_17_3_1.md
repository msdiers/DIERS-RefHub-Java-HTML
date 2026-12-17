# Windows-Pilot v0.17.3.1

Server und beide Clients schließen, ZIP in einen neuen Ordner entpacken. Bestehende synthetische DB, Profile und Tokens aus v0.17.3 weiterverwenden; keine Migration und kein erneutes Setup erforderlich. PowerShell jeweils im neuen Programmordner:

```powershell
.\Teamserver_starten.bat --db "$env:USERPROFILE\RefHubPilot173\team.sqlite3" serve
```

```powershell
.\Teamclient_starten.bat "$env:USERPROFILE\RefHubPilot173\ClientA"
```

```powershell
.\Teamclient_starten.bat "$env:USERPROFILE\RefHubPilot173\ClientB"
```

Beide Clienttitel müssen 0.17.3.1 anzeigen. URL http://127.0.0.1:8890, CA leer, bisherige Tokens erneut eingeben. Kein Zertifikat erforderlich. Server-API bleibt 0.17.3.

## Nachtest 1: Konflikt
B bleibt Editor von A. Beide wählen A-Sammlung und aktualisieren. Falls ein alter Konflikt automatisch angezeigt wird, zuerst bewusst auflösen. A ändert Titel; B ohne Aktualisieren ändert dieselbe Referenz. Erwartung: automatisch Konfliktdialog mit beiden Titeln, Nein behält Serverversion. Falls Abbrechen gewählt wird, bleibt Konflikt über den Button Konflikte / Conflicts zugänglich. Keine kommentarlos verworfene Änderung.

## Nachtest 2: Heartbeat / Offline
Aktions-Dropdown länger als 5 Sekunden offen lassen, dann schließen. Keine neue popdown-Ausnahme. Server mit Strg+C stoppen. Beide Clients bleiben geöffnet. Nach nächstem Heartbeat (ggf. Anfrage-Timeout abwarten) Offline – lokaler Cache. B ändert Titel, Offen: 1. B schließen, gleiches Profil erneut starten, bisheriger Token; Änderung muss offline erhalten bleiben. Server erneut starten. B ohne manuelle Aktualisierung: Online, Offen: 0. A aktualisieren; Titel von B sichtbar.

Nur synthetische Daten. Bei Fehler konkreten Schritt, Status und Traceback mitteilen. Keine Tokens teilen. Die vier bestandenen Tests aus v0.17.2 müssen nicht wiederholt werden.
