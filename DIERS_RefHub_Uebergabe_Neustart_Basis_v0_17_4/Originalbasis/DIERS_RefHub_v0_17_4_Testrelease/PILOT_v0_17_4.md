# DIERS RefHub v0.17.4 – Pilotanleitung für Windows

Nur synthetische Daten. Keine produktive Bibliothek verwenden. Kein Zertifikat nötig für localhost. Die beiden bestehenden Konten/Tokens und Profile aus v0.17.3.1 können weiterverwendet werden. Die Hauptanwendung bleibt v0.16.6; der separate Team-Pilot zeigt v0.17.4 an.

## 1. Vorbereitung
Alle alten Teamserver- und Clientfenster schließen. Release-ZIP vollständig in einen neuen Ordner entpacken und PowerShell dort öffnen. Vor dem ersten Serverstart die bisherige **Team**-Datenbank sichern, da sie automatisch von Schema 3 auf 4 migriert wird. Die Pfade beziehen sich auf die zuletzt benutzte Pilotumgebung `RefHubPilot1731`. Falls abweichend, tatsächlichen Pfad einsetzen.

```powershell
$db = "$env:USERPROFILE\RefHubPilot1731\team.sqlite3"
Test-Path -LiteralPath $db
```

Nur wenn `True`, Backup per SQLite-Backup-API (Server bleibt geschlossen):

```powershell
py -3 -c "import sqlite3,sys; s=sqlite3.connect(sys.argv[1]); d=sqlite3.connect(sys.argv[2]); s.backup(d); print(d.execute('PRAGMA integrity_check').fetchone()[0]); d.close(); s.close()" $db "$db.v01731_$(Get-Date -Format yyyyMMdd_HHmmss).bak"
```

Erwartete Ausgabe `ok`. Falls `False` oder Fehler: nicht starten, zuerst Pfad prüfen. Bei verlorenem Token neue synthetische Testumgebung in separatem Verzeichnis mit `team_pilot_setup.py` einrichten; kein bestehendes DB-Setup überschreiben. Keine Tokens weitergeben.

Server im neuen Programmordner:

```powershell
.\Teamserver_starten.bat --db "$env:USERPROFILE\RefHubPilot1731\team.sqlite3" serve
```

Client A und B jeweils in separatem PowerShell-Fenster, ebenfalls im neuen Ordner:

```powershell
.\Teamclient_starten.bat "$env:USERPROFILE\RefHubPilot1731\ClientA"
```

```powershell
.\Teamclient_starten.bat "$env:USERPROFILE\RefHubPilot1731\ClientB"
```

URL `http://127.0.0.1:8890`, CA leer, bisherige individuelle Tokens eingeben. Beide Clients zeigen v0.17.4 und Online. Der Server darf nicht mit v0.17.3.1 auf die migrierte Datenbank zurückgesetzt werden; für einen Rollback das Backup in einer separaten Testumgebung nutzen.

## 2. Drei gebündelte Abnahmetests

### Test A – automatische Aktualisierung (offener Befund v0.17.3.1)
- Beide Clients wählen die Sammlung von Pilot A. B muss Editor sein; gegebenenfalls Freigabe erteilen.
- B bearbeitet den Titel einer vorhandenen Testreferenz. A nicht manuell aktualisieren. EE: innerhalb der folgenden Heartbeat-Intervalle (ca. 5 s plus Netz-/Verarbeitungszeit, bei offenem Dialog später) erscheint die Änderung automatisch in A; Auswahl bleibt nach Möglichkeit bestehen.
- Server stoppen, beide Clients offline; B bearbeitet den Titel erneut. Server neu starten, kein manueller Trigger. EE: B überträgt automatisch und A übernimmt den neuen Titel ebenfalls automatisch. Die übrigen bereits abgenommenen Offline-Eigenschaften werden nicht separat wiederholt.

### Test B – PDF-Freigabe und Offline-Verfügbarkeit
- Im ZIP liegt eine synthetische Test-PDF `tests/fixtures/team_pilot_0174.pdf`. Keine echten Daten verwenden.
- A markiert eine gemeinsame Referenz, klickt `Team-PDFs / PDFs`, dann `Datei freigeben`, wählt die Test-PDF, bestätigt ausdrücklich die Freigabe.
- B wählt dieselbe Referenz. Für den Schreibschutz-Nachtest kann A B vorher als Reader freigeben; B lässt den Rollenwechsel automatisch aktualisieren. `Team-PDFs / PDFs` öffnen: PDF sichtbar, bei Reader Upload/Entzug deaktiviert. Datei markieren, `Offline verfügbar machen`; Status lokal verfügbar.
- Beide Datei-Dialoge schließen, Server stoppen. Offline-Status abwarten. B öffnet `Team-PDFs / PDFs`, markiert die Datei, klickt `PDF öffnen`, bestätigt. EE: Standardviewer öffnet die synthetische Datei. Viewer wieder schließen. Datei-Dialog schließen, Server wieder starten.
- A entfernt die PDF über `Freigabe entziehen`. B wartet auf Heartbeat und öffnet/aktualisiert den PDF-Dialog. EE: PDF nicht mehr verfügbar. Alternativ A entzieht die ganze Sammlung; B verliert den Zugriff. Bei Bedarf B für Test C wieder als Editor oder Reader berechtigen.

Hinweis: PDF-Freigaben sind auf alle Leseberechtigten einer Sammlung bezogen; es gibt keine zusätzlichen Rechte pro einzelner Person/Datei. Ein PDF darf in dieser Pilotversion maximal 8 MiB groß sein. Ein lokaler Download im verwalteten Cache ist nach Rechteentzug bei Reconnect zu entfernen; separat gespeicherte Dateien und externe Kopien sind nicht rückrufbar. Temporäre Viewerdateien werden beim normalen Schließen bestmöglich gelöscht.

### Test C – Team-CSL und Word
- A wählt die gemeinsame Sammlung und öffnet `Team-Zitierstile / CSL`, `Datei freigeben`. Als synthetischen Stil z. B. die im ZIP enthaltene `Word_Integration/styles/apa.csl` wählen; der gemeinsame Stil erhält eine eigene stabile Inhalts-ID. B öffnet den Dialog, prüft Sichtbarkeit.
- Die reguläre RefHub-Hauptanwendung schließen. Auf dem Rechner nur einen Team-Word-Piloten gleichzeitig aktivieren. Pandoc 3.x und das bereits abgenommene v0.16.6-Word-Add-in müssen lokal vorhanden sein. Keine Neuinstallation erforderlich, wenn diese bereits funktionieren.
- In Client B Sammlung von A auswählen, `Word Team aktivieren`, bestätigen. Ein neues, leeres Word-Testdokument öffnen; im RefHub-Ribbon die gemeinsame Referenz suchen/einfügen. EE: Zitation und Literaturverzeichnis erscheinen. Gemeinsamen Stil `Team · apa` wählen. EE: dynamische Darstellung funktioniert. Falls Metadaten geändert werden, im Dokument die RefHub-Aktualisierung auslösen; Änderung muss erscheinen. Bei Bedarf in Word einen anderen eingebauten Stil wählen und zurückwechseln.
- `Word Team deaktivieren`. Ein privat gebundenes Dokument darf nicht mit der Team-Schnittstelle umgebunden/überschrieben werden. Nur mit Kopien prüfen, niemals mit einem Produktivdokument. Nach Serverausfall ist die Team-Word-Schnittstelle bewusst nicht offline verfügbar; bestehende Word-Inhalte bleiben erhalten, Aktualisierung schlägt kontrolliert fehl.

Die lokale Word-Kompatibilitätsschnittstelle nutzt Port 8850 und das unveränderte Protokoll des v0.16.6-Add-ins. Es gibt keine automatische private/Team-Mischung in einem Dokument. Stile werden im Team-Client freigegeben, nicht in der Word-Stilverwaltung. Native Windows-Word-/Viewer-Funktion und Unternehmensnetz sind noch abzunehmen.
