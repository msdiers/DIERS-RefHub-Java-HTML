# DIERS RefHub v0.15.6 – Änderungsliste

## Neue Funktionen

1. **Bewertungsprojekte:** Projekte mit Namen und optionaler Beschreibung anlegen; bei neuen klinischen Bewertungen das Projekt explizit wählen. Neue Projekt- und Konsenstabellen in SQLite.
2. **Projektbezogene Auswertung:** Vergleich unabhängiger Bewertungen nur innerhalb derselben Kombination aus Projekt, Literaturreferenz und Bewertungsschema. Gleiche Publikationen in getrennten Projekten werden nicht vermischt.
3. **Projektfilter und Anzeige:** Projektfilter, Projektspalte, Projektauswahl im Bewertungsdialog und Projektkennung im Vergleichs-CSV.
4. **Manuelle Konsensentscheidung:** Einschlussentscheidung (`Include`, `Exclude`, `Unclear`), verantwortlicher Entscheider und verpflichtende Begründung; nur bei mindestens zwei unterschiedlichen Bewertern innerhalb desselben Projekts und Schemas. Kein automatisch generiertes Evidenz- oder Qualitätsurteil.
5. **Konsensübersicht:** Entscheidungen mit Projekt, Referenz, Schema, Entscheider, Begründung und Änderungsdatum ansehen und als JSON ausgeben. Frühere Konsensstände werden bei Änderung in einer eigenen Historientabelle aufbewahrt und als JSON exportiert.
6. **Migration:** SQLite-Schema 6 → 7 mit Sicherung vor der Migration. Vorhandene Bewertungen behalten ihre bisherigen Werte und werden als „Ohne Projekt“ geführt.
7. **Zweisprachigkeit:** Neue Bedienelemente in Deutsch und Englisch.

## Bewusst nicht verändert / Grenzen

- Referenzbibliothek, PDF-Anhänge und bestehende klinische Schemata bleiben unverändert.
- Ältere Bewertungen werden nicht automatisch einem neuen Projekt zugeordnet.
- Bewertungsprojekte können in dieser Version angelegt, aber noch nicht umbenannt oder gelöscht werden.
- Projektzugehörigkeit einer vorhandenen Bewertung wird aus Gründen der Nachvollziehbarkeit nicht stillschweigend änderbar gemacht.
- Lokale Audit- und Konsenshistorien sind keine manipulationssichere, personenbezogen authentifizierte Signatur.
