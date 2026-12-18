# Änderungsliste – DIERS RefHub PWA v0.8.0

## Team-PDF-Leserrechte

- Owner und Bearbeiter können beim Teilen einer einzelnen Team-PDF festlegen, ob Leser sie herunterladen dürfen. Der Standard bleibt aktiviert, sodass das bisherige v0.7-Verhalten bestehen bleibt.
- Berechtigte Owner/Bearbeiter können den Leserzugriff später je Datei gewähren oder entziehen. Jede Änderung erfordert eine Bestätigung und wird im Audit protokolliert.
- Die Team-PDF-Liste verbirgt Dateien für Leser ohne Leserecht. Der Server prüft dieselbe Berechtigung auch bei direkten Dateiabrufen und blockiert unberechtigte Leser.
- Dateien aus bestehenden v0.7-Datenbanken ohne ACL-Eintrag bleiben für Leser zugänglich. Beim Löschen der Teamkopie oder Referenz werden zugehörige ACL-Datensätze bereinigt; Backups enthalten die ACL-Tabelle.
- Die Freigabe ist rollenbasiert pro PDF und nicht individuell je Leser. Bereits heruntergeladene Dateien können nicht zurückgerufen werden.

## Version und Umfang

- PWA, Build-Ausgabe und Teamserver-Health aktualisiert auf v0.8.0.
- v0.7.0 und der Originalsnapshot bleiben unverändert. Die Tabellenmigration erfolgt beim Start des Teamservers additiv per `CREATE TABLE IF NOT EXISTS`.
- Der Stand bleibt ein Pilot-/Entwicklungsrelease. Unternehmensidentität, produktive TLS-/Deploymentabnahme, Last- und Betriebsfreigabe sind weiterhin offen.
