# DIERS RefHub v0.15.5 – Änderungsliste

**Basis:** v0.15.4 · **Stand:** 03.12.2026

## Neue Funktionen

1. **Archivierte Bewertungsschemata reaktivieren.** Unter „Bewertungsschemata verwalten“ → „Archivierte Schemata anzeigen“ bietet ein archiviertes Schema jetzt „Reaktivieren“. Dies entfernt nur den Archivstatus in SQLite. Die Felddefinition, bestehende Bewertungen und ihre Zuordnung bleiben erhalten. Nach Reaktivierung kann das Schema wieder für neue Bewertungen gewählt werden.
2. **Unabhängige Bewertungen gegenüberstellen.** Neue Aktion „Bewertungen vergleichen“ in der klinischen Bewertung. Es werden nur Referenz-/Schema-Paare mit mindestens zwei verschiedenen Bewertern gegenübergestellt. Für jedes Schemafeld zeigt die Ansicht die Werte der einzelnen Bewertungen sowie „Gleich“, „Unterschiedlich“ oder „Fehlend“.
3. **Vergleich als CSV exportieren.** Der feldweise Vergleich wird mit Schema- und Referenzkennung, Feldschlüssel, Status, Bewerter und Bewertungskennung exportiert. Es werden ausschließlich die durch die aktuell gesetzten Filter erfassten Bewertungen verwendet.
4. **Deutsch/Englisch** für sämtliche neuen Schaltflächen, Dialoge und Vergleichsstatus.
5. **Startanzeige** im Windows-Startskript auf v0.15.5 korrigiert.

## Unverändert / Schutzmaßnahmen

- Kein automatischer Konsens, kein automatisch vergebenes Evidenzlevel und keine Änderung bestehender Bewertungsurteile.
- Das Reaktivieren überschreibt weder vorhandene Felddefinitionen noch Bewertungen. Ein bereits verwendetes Schema bleibt gegen nachträgliche strukturelle Änderungen geschützt.
- SQLite-Schema unverändert (Version 6); keine Migration nötig.
- Das klinische Modul bleibt optional ein-/ausblendbar.

## Bekannte Grenzen

- Der Vergleich ist eine Gegenüberstellung; eine moderierte Konsensentscheidung und ein differenziertes Änderungs-Audit für Bearbeitungen werden noch nicht angeboten.
- Bei mehreren Bewertungen derselben Person erscheinen diese als eigenständige Bewertungen. Der Vergleich begründet keine Übereinstimmungsstatistik wie Kappa.
