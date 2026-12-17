# DIERS RefHub v0.14.20 – Testbericht

## Tatsächlich ausgeführte automatische Prüfungen
- `python -m unittest discover -s tests -p 'test_*.py' -q`: **186/186 bestanden** (30 s); Ausgabe enthält ResourceWarnings zu offenen SQLite-Verbindungen in bestehenden Tests, aber keine fehlgeschlagenen Tests.
- Alle `tests/test_*.js` unter Node.js ausgeführt: **57/57 Testskripte bestanden**, einschließlich neuem `test_i18n_composed_01420.js` mit acht gezielten Übersetzungsfällen.
- Die bestehende Referenz-/Export-/HTTP-Testbasis läuft ohne Fehler durch.

## Neu geprüfte Übersetzungsfälle
1. `APA-7-Vorschau (nach Referenztyp)` → `APA 7 preview (by reference type)`.
2. `Automatische Annäherung · kein CSL-Prozessor` → `Automatic approximation · not a CSL processor`.
3. Hinweis bei Feldvorlagenabweichung.
4. `Verlauf (3)` → `History (3)`.
5. Ausführungsstatus `Abgeschlossen` in einer zusammengesetzten Zeile → `Completed`.
6. „Zuletzt … Treffer … Durchläufe“ → vollständige englische Zusammenfassung.
7. Export des Rechercheprotokolls.
8. Erklärung der Speicherung von Suchdurchläufen.

## Noch nicht nachgewiesen
- Kein neuer vollständiger End-to-End-Test in einer realen Windows-/Browserumgebung; bitte gezielte Sichtkontrolle der beiden vom Nutzer gemeldeten Ansichten.
- Vollständige Zweisprachigkeit *aller* seltenen Spezialdialoge und die gesamte MUSS-Milestone-Konformität bleiben ungeprüft; dieses Release ist kein Abschlusszertifikat.

## Windows-Abnahme (nur zwei gezielte Sichttests)
1. Sprache **English** → Referenz Nr. 11 bearbeiten → zur APA-7-Vorschau scrollen. Überschrift, Erklärung und Feldvorlagenhinweis müssen Englisch sein. Eigene Feldnamen bleiben absichtlich unverändert.
2. **Research Hub** → gespeicherte Recherche mit mehreren Durchläufen öffnen. Die Schaltfläche muss `History (N)` zeigen; Status `Completed` bzw. `Incomplete`, Treffermengen als `results`, Kopfzeile `Last run`.

Bei Abweichung genügt je ein Screenshot. Bereits bestandene Im-/Export- und Volltext-Tests sind nicht erneut nötig.
