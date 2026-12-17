# DIERS RefHub v0.17.3.1 – Korrekturrelease

- Basis: ausgeliefertes ZIP v0.17.3. Ausschließlich Team-Client, GUI-Test und Dokumentation geändert. Server-API bleibt 0.17.3, keine Schemaänderung; bisherige Pilotprofile und Tokens weiterverwenden.
- Windows-Traceback `KeyError: 'popdown'`: direkter Tcl-Aufruf `grab current` statt `root.grab_current()`, der interne Tcl-Fenster fälschlich als Python-Widgets auflösen wollte. Auch die asynchrone Heartbeat-Rückgabe nutzt die neue Prüfung.
- Heartbeat plant nächsten Durchlauf im finally-Block, auch bei einer Ausnahme; Fehler werden protokolliert. Keine Heartbeat-Verarbeitung während eines modalen Konfliktdialogs.
- Neu erkannte Versionskonflikte lösen automatisch einen Entscheidungsdialog aus. Lokale und Serverversion werden angezeigt; Ja = lokale Version erneut auf Basis der angezeigten Revision senden, Nein = Serverversion behalten, Abbrechen = Konflikt bleibt über Konflikte-Button zugänglich. Pro Operations-ID wird der automatische Dialog einmal angezeigt.
- Hauptanwendung, Word-Integration, Teamserver und Synchronisations-Datenmodell unverändert.
- Abnahme v0.17.3: Titelbearbeitung funktioniert auf Windows, konkurrierende Änderung überschreibt Server nicht; kein sichtbarer Dialog, Offline-Status nicht erkennbar, Heartbeat-Traceback. Offline-Neustart und Sync nicht abgenommen.
- Keine produktive Netzfreigabe. Native Windows-Abnahme der Korrektur offen.
