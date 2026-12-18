# Entwicklungsauftrag v0.17 – interne Teamzusammenarbeit
Verbindliche Basis: v0.16.6. Original-Lastenheft Abschnitt 4.8, UI-06, Q-01–03 und AT-12 beachten. Der folgende Releasezuschnitt ist ein Planungsvorschlag, keine Abnahme.

## Zielarchitektur und Abgrenzung
Zentraler authentifizierter Serverdienst im Unternehmensnetz bzw. autorisierten VPN; Server kontrolliert Datenbank und Dateien. Kein gemeinsamer direkter SQLite-Zugriff über SMB. Datenbanktechnologie serverseitig anhand Transaktionen, Last, Backup und Deployment entscheiden (SQLite lokal am Server möglich, nicht vorentschieden). Lokaler Client behält private Bibliothek und Offline-Funktion; Browser als UI weiterhin nutzbar. Teamdaten explizit freigeben, lokal nur gemäß Berechtigung verfügbar machen. Keine automatische Veröffentlichung der bisherigen Bibliothek. Server-API, lokale API, Authentifizierung und Synchronisationsgrenzen sauber trennen. TLS, sichere Credential-Speicherung, serverseitige Autorisierung aller Endpunkte einschließlich Downloads, keine bloße Host-/Origin-Prüfung als Authentifizierung. Keine öffentlichen Dienste für Teamdaten; externe Literaturrecherche/CSL-Suche weiterhin bewusst separat.

## Anforderungsmatrix (sinngemäß aus unverändertem Lastenheft)
| ID | MUSS / Abnahmekern |
|---|---|
| COL-01 | Private lokale Bibliothek ohne Netz und ohne Serveranmeldung nutzbar. |
| COL-02 | Interner Teamserver, gemeinsamer Sync im isolierten Unternehmensnetz. |
| COL-03 | Nur explizite Freigaben; neuer privater Bestand für andere nicht auffindbar. |
| COL-04 | Eigentümer, Bearbeiter, Leser; Leser kann nicht schreiben oder Freigaben erweitern. |
| COL-05 | Private Referenzen, Bewertungen, Notizen und Anhänge getrennt; Freigabe veröffentlicht diese nicht automatisch. |
| COL-06 | Parallele Bearbeitung freigegebener Bestände; zwei Benutzer ändern unterschiedliche Referenzen gleichzeitig. |
| COL-07 | Berechtigt lokal verfügbare Teamdaten offline lesen/bearbeiten, dauerhafte Queue, Synchronisation nach Reconnect. |
| COL-08 | Widersprüchliche Änderungen als Konflikt sichtbar und auflösbar; kein stilles last-write-wins. |
| COL-09 | Audit Bearbeiter/Zeit/Datensatz/Feld; Wiederherstellen früherer Zustände SOLL. |
| COL-10 | Entzug serverseitig sofort wirksam; unberechtigte lokale Sync-Kopien nach Reconnect entfernen; Offline-/externe Kopien als Grenzen offenlegen. |
| COL-11 | PDF separat freigeben; direkte URL darf Berechtigung nicht umgehen. |
| UI-06 | Online/offline, ungesendete Änderungen, Sync-Fehler und Konflikte sichtbar. |
| Q-01/02/03 | Integrität, verschlüsselter/authentifizierter Zugriff, Backup/Restore. |

## Planung
- 0.17.0: Architektur, getrennte lokale/Team-Datenhaltung, stabile Identitäten, Versionierung, Migration/Backup und minimale Server-API. Keine produktive Migration ohne Sicherung. Bestehende Word-Dokumente und UUID/Referenz-IDs berücksichtigen; Konflikte bei Zusammenführung nicht stillschweigend auflösen.
- 0.17.1: Client-Server-Kommunikation, provisorische Windows-Server-/Client-Bereitstellung (Startskripte, Konfiguration, Logs), authentifizierter Zugriff, Status und erste Zweiclient-Tests. Kein endgültiger Installer.
- 0.17.2: Rollen, explizite Freigabe und Entzug, private/Team-Kontexte auch für klinische Bewertungen, Gruppen, Notizen, Exportprofile und Dateien. Default deny, keine Rechteausweitung über direkte IDs/URLs.
- 0.17.3: Offline-Sync, persistente Outbox, Revisions-/Konfliktregeln, Audit und Wiederverbindung, wiederholbare/idempotente Operationen, Löschungen und Rechteentzug. Offline nicht als optional streichen.
- 0.17.4: PDF-Schutz und zentrale Dateien, Stilverwaltung und Word-Kompatibilität. Getrennte Freigabe von PDFs, keine unkontrollierten Kopien; private Daten bleiben lokal. Stabile Stilkennungen und bereits zitierte Dokumente erhalten; Word muss autorisierte Teamdaten verarbeiten können. Festlegen wo Pandoc läuft und wie optionale lokale Integration mit Server kommuniziert; keine Annahme dass aktuelles COM-Add-in unverändert netzwerkfähig ist.
- 0.17.5: Konsistente Backups inklusive PDFs/Stile/ACL/Audit/Sync-Zustände, Restore, Last- und Störtests, realer Netzwerktest und Abgleich COL/UI/Q. Umfang ggf. anpassen; sechs Releases sind Schätzung.

## Teststrategie
Synthetische Bibliotheken und mindestens zwei unabhängige Clientprofile/Prozesse, getrennte Konten; echte HTTP-Integration, parallele Schreibvorgänge, gleiche/verschiedene Referenzen, Dubletten, Retry, Timeout/Abbruch, Crash/Restart, Konfliktauflösung, Reconnect, Rechteentzug und direkte URL, unberechtigte Metadaten/Notizen/PDFs, Migration alter DB und Word-Bindungen, Backup-Restore mit Stilordner, Regression v0.16.6. Tests der Windows-Firewall/Unternehmensrichtlinien, realer Netzwerkzugriff und Word auf mehreren Arbeitsplätzen gezielt beim Anwender. Nicht bestandene oder nicht ausgeführte Tests offen ausweisen.

## Noch zu klären (nicht erfunden)
Serverbetriebssystem, IT-Vorgaben für TLS/Zertifikate/Authentifizierung (lokale Accounts vs. AD), Nutzeranzahl/Last, Speicher- und Backupziele, Netz/VPN, Offline-Cache- und Widerrufsregeln, endgültige Windows-Hülle. Erst Architektur/Fixtures ausarbeiten, konkrete IT-Angaben nur bei Bedarf anfordern. Keine produktiven IPs, Zugangsdaten oder Freigaben im Paket.
