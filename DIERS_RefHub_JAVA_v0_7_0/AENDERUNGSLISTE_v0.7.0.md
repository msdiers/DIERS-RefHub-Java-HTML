# Änderungsliste – DIERS RefHub PWA v0.7.0

## Explizite Team-PDF-Freigabe

- Team-PDFs werden unabhängig von bibliografischen Referenzdaten geteilt. Referenzfreigabe überträgt keine privaten PDFs.
- Owner und Bearbeiter können in einer Teamreferenz einen lokalen Anhang einzeln auswählen. Vor der Übertragung zeigt die Anwendung eine Bestätigung; die lokale Originaldatei bleibt unverändert.
- Teammitglieder können freigegebene Dateien online herunterladen. Owner und Bearbeiter können die Teamkopie entfernen; Leser erhalten keine Upload- oder Entfernen-Aktion.
- Der Server verlangt Authentifizierung und Sammlungsmitgliedschaft bei jeder Anfrage, prüft PDF-Inhalt und SHA-256 und begrenzt einzelne Dateien auf 8 MiB. Freigabe, Entfernung und Referenzlöschung werden protokolliert.
- Geteilte PDFs werden nicht im Service-Worker-Cache oder in der Offline-Outbox gespeichert.

## Versions- und Lieferumfang

- PWA, Build-Ausgabe und Teamserver-Health aktualisiert auf v0.7.0.
- Die bestehende SQLite-Tabelle `team_assets` und das vorhandene Audit-Log werden wiederverwendet; keine Datenbankmigration.
- v0.6.0 und der Originalsnapshot bleiben unverändert. Team-PDF-Rechte folgen der Sammlungsmitgliedschaft; eine separate ACL pro Datei ist nicht Bestandteil dieses Releases.
- Das Release bleibt ein Pilot-/Entwicklungsstand. Unternehmensidentität, produktive TLS-/Deploymentabnahme, Last- und Betriebsfreigabe bleiben offen.
