# Testbericht – DIERS RefHub PWA v0.11.0

## Ergebnis

Das Export Studio übernimmt jetzt die gefilterte Bibliotheksansicht als Referenzumfang. Browser-E2E bestätigte passende Such- und Gruppenansichten sowie den leeren Trefferfall ohne Ausweitung auf die gesamte Bibliothek. v0.11.0 bleibt ein Pilot-/Entwicklungsstand und ist keine Produktfreigabe.

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `py -3.11 build_pwa.py` | Erfolgreich; erzeugte PWA zeigt v0.11.0 |
| Browser-E2E: Suchansicht | Eine passende synthetische Referenz wurde angezeigt und exakt in den Exportumfang übernommen |
| Browser-E2E: Gruppenansicht | Eine passende synthetische Referenz wurde angezeigt und exakt in den Exportumfang übernommen |
| Browser-E2E: leere Trefferliste | 0 Treffer; der Exportumfang blieb leer und wurde nicht auf die Bibliothek erweitert |
| Paritätsmatrix | 71 Anforderungen; EXP-01 teilweise umgesetzt, übrige Punkte entsprechend dem aktuellen Nachweisstand |

Die Browserprüfung verwendete ausschließlich synthetische In-Memory-Referenzen. Sie wurden nicht dauerhaft gespeichert.

## Nicht abgenommen

- Smart- und Combination-Group-Ansichten sind nicht separat end-to-end geprüft.
- Die übrigen offenen MUSS-/SOLL-Anforderungen, vollständige Betriebs- und Sicherheitsabnahme sowie Produktfreigabe bleiben offen.
