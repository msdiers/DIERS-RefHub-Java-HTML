# Testbericht – DIERS RefHub PWA v0.12.0

## Ergebnis

Exportprofile können eine aktuelle Such-/Filteransicht als dynamische Kriterien speichern. Browser-E2E bestätigte, dass Suche und manuelle Gruppe beim erneuten Ausführen berücksichtigt werden und geänderte Gruppenmitgliedschaften den Profilumfang aktualisieren. v0.12.0 bleibt ein Pilot-/Entwicklungsstand und ist keine Produktfreigabe.

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `py -3.11 build_pwa.py` | Erfolgreich; erzeugte PWA zeigt v0.12.0 |
| Browser-E2E: Suchprofil | Profilkriterien selektierten die passenden synthetischen Datensätze |
| Browser-E2E: Gruppenprofil | Nur aktuelle Mitglieder der gewählten Gruppe wurden exportiert |
| Browser-E2E: geänderte Mitgliedschaft | Neu hinzugefügtes Gruppenmitglied erschien bei erneutem Profilaufruf; entferntes Mitglied wurde ausgeschlossen |
| Browser-E2E: leere Treffer | Kein Treffer führte nicht zu einem Fallback auf die gesamte Bibliothek |
| Paritätsmatrix | 71 Anforderungen; EXP-07 teilweise umgesetzt, übrige Punkte entsprechend dem aktuellen Nachweisstand |

Die Browserprüfung verwendete synthetische In-Memory-Referenzen und temporäre Profilobjekte. Sie wurden nicht dauerhaft gespeichert.

## Nicht abgenommen

- Smart- und Combination-Group-Profile sowie alle Kombinationen aus Vorlage, Zielordner und Ausgabeformat sind nicht vollständig end-to-end geprüft.
- Die übrigen offenen MUSS-/SOLL-Anforderungen, vollständige Betriebs- und Sicherheitsabnahme sowie Produktfreigabe bleiben offen.
