# Änderungsliste v0.17.2
- Basis: vollständiges v0.17.1-ZIP; private Hauptanwendung/Word unverändert.
- Team-Schema 2: additive Mitgliedschaftshistorie mit Akteur, Ziel, alter/neuer Rolle, Zeit, Sammlung.
- Authentifizierte Sammlungserstellung, Mitgliederliste (nur Owner), explizite Freigabe Reader/Editor und Entzug per UUID. Keine globale Nutzerliste; kein Eigentümerwechsel.
- Schreibrechte auf Server geprüft; nicht berechtigte direkte Sammlungs-IDs ergeben 404, Reader-Schreibversuch 403, Revisionskonflikt 409. ACL-Mutationen und Schreibzugriffe beginnen SQLite-Schreibtransaktion vor Rollenprüfung.
- Bibliografische Allowlist mit skalaren Werten; unbekannte/nested Felder abgewiesen. Ausgabe und Konfliktantwort alter Datensätze projiziert. Kein Upload lokaler Dateien, Bewertungen, Gruppen, Notizen oder Exportprofile. Altbestände nicht physisch gelöscht.
- Separater Tk-Pilot: Sammlung anlegen, UUID anzeigen, Mitgliedschaften verwalten, synthetische Referenztitel anlegen/bearbeiten, Sammlungsliste aktualisieren. Konfliktmeldung derzeit HTTP-Code; Wiederverbindung erforderlich. Keine persistierte Teamreferenz oder Credentials.
- Windows-Startskripte bleiben provisorisch; kein Installer. API-Version 0.17.2; Pilotclient und Server gemeinsam aktualisieren.
- Grenzen: UI nicht in Hauptbibliothek integriert; keine vollständige Referenzfreigabe, Offline-Sync, PDF-/Word-Team-Funktion, Team-Gruppen-/Bewertungskontexte, automatische Statusüberwachung oder Produktionsauthentifizierung. Synthetische Daten ausschließlich.
