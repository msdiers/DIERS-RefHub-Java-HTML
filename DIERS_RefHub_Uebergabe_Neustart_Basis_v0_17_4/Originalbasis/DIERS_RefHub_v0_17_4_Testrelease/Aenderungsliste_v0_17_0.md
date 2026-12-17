# DIERS RefHub v0.17.0 – Änderungsliste

**Basis:** unveränderte vollständige v0.16.6-ZIP (SHA-256 `13fe209f956a78a16acfed014c2aa8ed957f3817e143b43fb6a7589d1f808579`). Keine Datenbankänderung am bestehenden Einzelplatzsystem.

## Neu
1. `refhub_team.py`: vollständig separater serverseitiger Team-Store (SQLite, FK-Integrität, Transaktionen) mit Benutzer- und Sammlungstabellen und minimaler HTTP-API. Ausschließlich `127.0.0.1`, kein Netzwerk-Rollout.
2. Separate lokale Team-Cache-Datenbank mit dauerhaften Tabellen für Team-Referenzen, Outbox und Konflikte; private Einzelplatzbibliothek/Word-ID bleiben unberührt.
3. Expliziter Vorbereitungsweg mit Integritätsprüfung der privaten Datenbank, konsistenter SQL-Datenbanksicherung und leerem Team-Cache; keine heimliche Veröffentlichung, keine automatische Referenzübernahme.
4. Stabiler UUID-Schlüsselbereich für Team-Referenzen und eigene Team-Collections; optimistische Revisionierung mit HTTP 409 bei Konkurrenz; Audit je Änderung.
5. Tokenbasierter Entwicklerzugriff und serverseitige Prüfung der vorhandenen Collection-Zugehörigkeit. Ohne erteilte Mitgliedschaft nicht sichtbar. Private Felder über eine anfängliche Negativliste blockiert; noch kein vollständiges Sharing-/Declassification-Modell.
6. Neue Integrations-, Isolations-, Migrations-, Persistenz- und Paralleltests in `tests/test_team_0170.py`.
7. `ARCHITEKTUR_v0_17_0.md` mit Sicherheitsgrenzen, Roadmap und lokalen Entwicklerbefehlen.

## Bewusst noch nicht realisiert
- Keine vollständige Client-Anbindung, keine Teamansicht im Browser, kein Synchronisationsworker. Lediglich persistentes Schema für Outbox/Konflikte.
- Keine Einladungen/ACL-Verwaltung oder Widerrufsfluss, kein PDF-/Clinical-/Notiz-/Gruppen-Teilen, keine Konfliktauflösungs-UI, keine TLS-/AD-/Windows-Dienstbereitstellung, keine Serverbackup-Komplettlösung.
- Bestehendes Word-Add-in verarbeitet weiterhin lokale Bibliotheksdaten; keine unterstellte Teamfähigkeit.
- Keine Änderungen an der finalen Windows-Installer-Roadmap INST-WORD-01 oder an der offenen Browser/WebView2-Entscheidung.

**Abnahme:** Entwickler-Backendbasis, nicht Multi-User-Milestone und nicht produktiv netzwerkfreigeben.
