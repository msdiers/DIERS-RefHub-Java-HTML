# DIERS RefHub v0.15.7 – Änderungsliste

## Neue Funktionen

1. **Projektbezogene Klinische Auswertung:** Neue Schaltfläche „Projektübersicht und Bericht“ im Bereich Klinische Bewertung. Zeigt Auswertungen für alle Projekte, ein ausgewähltes Projekt oder „Ohne Projekt“.
2. **Kennzahlen:** Anzahl unterschiedlicher Publikationen (projektbezogen), Bewertungsgruppen, gespeicherter Einzelbewertungen, vergleichbarer Gruppen sowie offener und dokumentierter Konsensentscheidungen.
3. **Referenzbezogene Übersicht:** Pro Projekt/Publikation/Schema Anzahl Bewertungen und unabhängiger Bewerter, abweichende vollständig erfasste Feldwerte sowie der manuell dokumentierte Konsens.
4. **Konsens nach Änderung der Bewertungsgruppe:** Wenn die IDs der zugehörigen Bewertungen gegenüber der protokollierten Konsensentscheidung geändert wurden, wird der Konsens als „Erneut prüfen“ gekennzeichnet (keine automatische Neubeurteilung).
5. **Export:** Druckbarer, vollständig lokal erzeugter HTML-Bericht mit Einzelwerten, Bewertern, Begründung und Konsensstatus; zusätzlicher CSV-Überblick inklusive Projekt-/Referenz-/Schema-IDs. HTML-Sonderzeichen in Nutzereingaben werden escaped; CSV-Formelpräfixe werden entschärft.
6. **Neuer read-only API-Endpunkt:** `GET /api/evaluation/report[?project_id=…]` mit Projektvalidierung, Origin-Prüfung und gebündelter SQLite-Abfrage.
7. **Zweisprachigkeit:** Neue Oberfläche DE/EN.

## Bewusst nicht verändert

- Bibliografische Referenzen, Bewertungsschemata, Bewertungen, Konsensentscheidungen und Historie werden nicht verändert.
- Keine neue Datenbankmigration (weiterhin SQLite-Schema 7).
- Die Kennzahlen und Feldabweichungen sind deskriptiv. **Keine automatische Evidenzklassifikation, qualitative Methodenbewertung oder Konsensentscheidung.**
- Die neue Übersicht nutzt den **Projektfilter**, nicht die übrigen Feld- und Statusfilter der Bewertungsübersicht.
- Änderungen an Feldwerten bei unveränderten Bewertungs-IDs werden gegenwärtig nicht als veralteter Konsens erkannt; der Bericht markiert nur geänderte zugeordnete Bewertungs-IDs.
