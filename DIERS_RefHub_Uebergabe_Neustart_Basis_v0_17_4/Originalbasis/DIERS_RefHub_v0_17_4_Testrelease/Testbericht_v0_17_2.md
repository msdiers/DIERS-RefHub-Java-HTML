# Testbericht v0.17.2

## Automatisiert – tatsächlich ausgeführt
Linux, Python unittest modulweise, Node.js für JS-Skripte, vier parallele Modulprozesse, Timeout 60 s je Modul. Vollständiges Protokoll: Regression_v0_17_2.json.
- 60 Python-Testmodule: 272 Tests, 0 Fehler, 0 Skips.
- 68 JavaScript-Testskripte: 68 erfolgreich, 0 Fehler.
- 14 Teamtests in obiger Python-Summe, davon 5 neu in test_team_0172.py.
- Neu: echte HTTP-Integration (drei Konten), Default-deny und Direktzugriff, Freigabe Reader/Editor, Rückstufung, Rechteentzug, unzulässige Weiterfreigabe, Owner-Schutz, unbekannte Ziel-ID, Revisionskonflikt, ACL-Audit, Persistenz, private/verschachtelte Felder, Schema-1-Migration und Projektion alter Daten in Lese-/Konfliktantworten.
- Bestehende Tests: parallele Referenzänderung und Konflikte, TLS mit gültigem/ungültigem Zertifikat, Offline-Erkennung, private DB unverändert, Word-/Pandoc-Regression.

## Nicht durchgeführt / offene Grenzen
Windows-Batch-Start, echte Windows-Tk-Interaktion und physische Netzwerkabnahme, Unternehmens-IT-Richtlinien, Word-Integration unter Windows. Keine separate vollständige GUI-Interaktionsprüfung. Kein simultaner ACL-Widerruf/Schreib-Stresstest in diesem Release; Transaktionen sind serverseitig vorgesehen. Keine Offline-Sync-, Datei-, produktive Authentifizierungs- oder vollständigen Teamkontexttests, da Funktionen nicht implementiert. Kein vollständiger COL-03/05/10-Abschluss: bestehende private Referenzen können noch nicht gezielt übernommen werden; Teamkontexte und Offline-Kopien sind noch nicht umgesetzt. Keine erneute manuelle Abnahme der eingefrorenen Hauptanwendung erforderlich.

## Manuell
Fünf Prüfschritte in PILOT_v0_17_2.md; lokale Zweiclient-Abnahme möglich, physischer TLS-Netzwerktest mit IT optional zu diesem Zeitpunkt, vor Milestone-Abschluss erforderlich. Synthetische Daten verwenden.
