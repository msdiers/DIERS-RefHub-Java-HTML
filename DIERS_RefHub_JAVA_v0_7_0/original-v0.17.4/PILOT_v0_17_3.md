# DIERS RefHub v0.17.3 – Windows-Pilot / zwei Nachtests

Nur synthetische Daten. Beide Teamclients und Teamserver aus dem neuen ZIP starten; alte Version nicht parallel betreiben. Python 3 mit Tkinter. Keine IT-Freigabe, kein Zertifikat und kein zweiter Rechner für die lokale Abnahme. Unternehmensnetz weiterhin nur mit geprüftem TLS gemäß PILOT_v0_17_1.md; nicht produktiv einsetzen.

## Vorbereitung (einmalig)
1. Alte Pilotfenster schließen und neues ZIP vollständig in einen **neuen** Ordner entpacken. PowerShell im neuen Ordner öffnen.
2. Wenn die bisherigen Pilotkonten und ihre Tokens noch verfügbar sind, bisherige DB und Profile weiterverwenden. Vor dem ersten Start der v0.17.3 unbedingt die gestoppte Team-DB sichern (Schema 2 → 3, v0.17.2 kann Schema 3 nicht öffnen):

```powershell
Copy-Item -LiteralPath 'C:\RefHubPilot172\team.sqlite3' -Destination "C:\RefHubPilot172\team_v172_$(Get-Date -Format yyyyMMdd_HHmmss).sqlite3" -ErrorAction Stop
.\Teamserver_starten.bat --db C:\RefHubPilot172\team.sqlite3 serve
```

In zwei weiteren PowerShell-Fenstern im **neuen Programmordner**:

```powershell
.\Teamclient_starten.bat C:\RefHubPilot172\ClientA
```

```powershell
.\Teamclient_starten.bat C:\RefHubPilot172\ClientB
```

Jeweils mit eigener bisheriger Token-Zeichenfolge, `http://127.0.0.1:8890`, CA leer verbinden. Tokens nicht in Screenshots oder Nachrichten teilen. Beide Fenster müssen v0.17.3 anzeigen. Falls Tokens nicht mehr verfügbar sind, eine frische synthetische DB unter `C:\RefHubPilot173\team.sqlite3` anlegen (`py -3 team_pilot_setup.py --db C:\RefHubPilot173\team.sqlite3`); dann entsprechende Pfade für Server und beide Profile verwenden. Setup **nicht** gegen eine vorhandene DB ausführen.

## Test 1 – Nachtest aus v0.17.2: Bearbeitung und Konflikt
A hat B im vorherigen Test 5 die Freigabe entzogen. Daher A-Sammlung auswählen, „Bearbeiter freigeben / Share editor“, UUID B eingeben, bestätigen. B „Read / Aktualisieren“, Sammlung von A auswählen. Beide lesen dieselbe Referenz auf derselben Revision. (Bei frischer DB kann die bereits vorhandene synthetische Referenz verwendet werden.)

- A markiert die Referenz und klickt auf den neuen **Button „Titel bearbeiten / Edit title“**. Titel `Änderung A` eingeben, bestätigen und Online/Offen: 0 abwarten.
- B **nicht** aktualisieren. Dieselbe, noch alte Referenz markieren, über den Button `Änderung B` eingeben und bestätigen.
- Erwartung: Dialog zur Titeleingabe öffnet sich in beiden Fenstern. B meldet `Konflikte: 1`; der Titel von A bleibt am Server erhalten. In B auf „Konflikte / Conflicts“ klicken. Dialog zeigt lokale und Serverversion samt Revision. **Nein** wählt die Serverversion. B zeigt `Änderung A` und `Konflikte: 0`.

Hinweis: Im Online-Leerlauf prüft der Client die Erreichbarkeit und Mitgliedschaften, nicht automatisch Referenzrevisionen. Daher ist der Konflikttest trotz Herzschlag möglich. Wenn sich die Revision durch eine bewusst ausgelöste Aktualisierung bereits geändert hat, beide erneut auf denselben Stand bringen und den Ablauf wiederholen.

## Test 2 – Offline, Neustart und automatische Synchronisation
B bleibt Editor der A-Sammlung. Beide Clients geöffnet lassen. Teamserver im Serverfenster per Strg+C beenden; ggf. Batch-Pause beenden. Im B-Client auf `Offline – lokaler Cache` warten (Prüfintervall 5 s; abhängig von Anfragezeit). A/B dürfen weiter laufen.

- B markiert dieselbe Referenz, nutzt den neuen Bearbeitungsbutton und speichert `Offline Änderung B`.
- Erwartung: Titel lokal sichtbar, Zeile mit `lokal`, Status `Offen: 1`.
- B-Fenster schließen; über den oben verwendeten Startbefehl **dasselbe** Profil erneut öffnen, während der Server noch gestoppt ist. Server-URL und ursprünglichen Token eingeben. Erwartung: Offline-Anmeldung, lokale Änderung und `Offen: 1` bleiben erhalten.
- Teamserver mit identischem DB-Pfad und Port wieder starten. B geöffnet lassen; kein manuelles Aktualisieren in B nötig. Erwartung: B wechselt automatisch auf Online, `Offen: 0`, kein Konflikt. A nach Bedarf „Read / Aktualisieren“: Titel `Offline Änderung B` sichtbar.

Weitere bereits bestandene Tests 1/2/3/5 aus v0.17.2 müssen nicht erneut manuell wiederholt werden. Die Löschfunktion, Retry/Idempotenz und Rechteentzug bei Reconnect sind automatisiert geprüft. Physische Windows-Netzwerkabnahme bleibt offen. Bei Fehler bitte konkreten Schritt und Status/Fehlertext nennen; Token in Screenshots verdecken.

## Sicherheitsgrenzen
Offline-Berechtigungen können ohne Serverkontakt nicht in Echtzeit widerrufen werden. Sobald der Server den Entzug meldet, wird der lokale Snapshot entfernt und eine blockierte Änderungsmeldung angezeigt. Bereits außerhalb der Anwendung kopierte Daten, Backups oder forensische Dateireste sind nicht fernlöschbar. Cache und Pilotprofile sind nicht verschlüsselt; nur getrennte synthetische Profile verwenden. Keine produktive Netzfreigabe oder Installeränderung.
