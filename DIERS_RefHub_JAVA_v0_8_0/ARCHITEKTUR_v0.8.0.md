# Architekturentscheidungen – PWA v0.8.0

## Leserzugriff pro Team-PDF

- Die Berechtigung ist an Sammlung, Referenz und PDF-Digest gebunden. Owner und Bearbeiter können Dateien unabhängig von diesem Flag lesen; Leser benötigen `reader_access=true`.
- `pwa_pdf_permissions` speichert nur explizit gesetzte ACLs. Ein fehlender Datensatz wird als erlaubt behandelt, damit vorhandene v0.7-Dateien ohne Migration ihr bisheriges Verhalten behalten. Neue Uploads setzen den Wert standardmäßig auf erlaubt.
- Owner/Bearbeiter ändern den Wert über den authentifizierten Teamserver-Endpunkt. Leser können die ACL weder lesen noch ändern, und direkte Dateiabrufe verwenden dieselbe serverseitige Autorisierung wie die Auflistung.
- Freigabe, Rechteänderung, Entfernen und Referenzlöschung werden auditiert. ACL-Zeilen werden beim Entfernen der Teamkopie bzw. Referenz bereinigt.

## Persistenz, Datenschutz und Betrieb

- Die ACL-Tabelle wird beim Erzeugen des `PwaTeamStore` angelegt. Bestehende `team_assets`-Daten bleiben unverändert; normale SQLite-Backups umfassen ACL und PDFs gemeinsam.
- Die Berechtigung gilt für die Leserrolle der ganzen Sammlung, nicht für einzelne Benutzer. Eine bereits übertragene lokale PDF-Kopie kann nicht zurückgerufen werden.
- PDFs werden weiterhin nicht offline zwischengespeichert. Server-Tokens, TLS-/Deploymentabnahme, Backupplanung/Restorebetrieb und Lasttests bleiben Teil der Pilotgrenzen.
