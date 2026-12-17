# DIERS RefHub v0.17.1 – Änderungsliste
Basis: vollständiges v0.17.0-Testrelease; private App und Word-Komponenten unverändert.
- Teamserver: TLS 1.2+, explizite IPv4-Bindung, keine unverschlüsselte LAN-Bindung; authentifizierter Identitätsendpunkt /v1/me.
- Separater provisorischer Team-Client (Tkinter): Verbindung, Zertifikatsprüfung, Sammlungs- und Referenzansicht (nur Lesen), Fehlerstatus bei Aktion, getrennte Profilpfade, Konfiguration und Log. Token nur im Arbeitsspeicher. Keine Proxy- oder Redirect-Weiterleitung.
- Windows-Startskripte für Teamserver und Teamclient; synthetisches Pilotsetup mit zwei Konten, verweigert Überschreiben vorhandener DB; Anleitung PILOT_v0_17_1.md.
- Kein finaler Installer. Kein Zugriff des Teamclients auf private Bibliothek, keine automatische Freigabe, keine persistente Teamdatenkopie.
- Noch offen: gemeinsame Sammlungen/Freigaben, Integration in Haupt-UI, Rollenverwaltung, Schreib-UI, laufender Status, Offline-Sync/Entzug, Tokenrotation, Team-PDF/Word, Windows-/LAN-Abnahme. Ausschließlich synthetische Daten im IT-freigegebenen Pilotnetz.
