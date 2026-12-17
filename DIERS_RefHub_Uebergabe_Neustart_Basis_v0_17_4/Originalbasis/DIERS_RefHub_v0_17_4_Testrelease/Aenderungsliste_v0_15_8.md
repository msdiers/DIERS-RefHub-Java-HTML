# DIERS RefHub v0.15.8 – Änderungsliste

**Version:** 0.15.8 · **Milestone:** Klinische Literaturbewertung · **Iteration:** 9/10

## 1. Navigation und Bedienbarkeit
- Die elf bisherigen gleichrangigen Kopfzeilenaktionen wurden in **fünf Arbeitsbereiche** gegliedert: **Bewertungen**, **Vergleiche**, **Projekte**, **Schemata**, **Berichte & Export**.
- Jeder Arbeitsbereich zeigt nur seine zugehörigen Funktionen. Die Bewertungs- und Filterliste bleibt darunter verfügbar; bereits verwendete API-Funktionen bleiben erhalten.
- Die aktiven Bereiche werden visuell und mittels `role="tab"` / `aria-selected` gekennzeichnet. Die Beschriftungen sind DE/EN übersetzt.

## 2. Erweiterte Projekt-CSV
- Im Dialog **„Projektübersicht und Bericht“** werden jetzt zwei verschiedene CSV-Varianten angeboten:
  - **Projektübersicht als CSV:** bisheriger kompakter Export; eine Zeile pro Projekt/Publikation/Schema.
  - **Bewertungsdetails als CSV:** **eine Zeile pro Einzelbewertung** inklusive Projekt, Referenz, Schema, Bewertungs-ID, Bewerter, Erstellungs- und Änderungszeitpunkt, Vergleichs- und Konsensinformationen sowie **aller tatsächlich im Bericht enthaltenen individuellen Schemafeldwerte** (Spalten `field_<technischer_schlüssel>`).
- Ein Feldwert wie `method_quality=3` beziehungsweise `method_quality=1` erscheint damit für Bewerter S und T in **zwei getrennten Datensätzen**, anders als in der bisherigen kompakten CSV.
- Die Detail-CSV enthält UTF-8-BOM zur leichteren Excel-Übernahme; CSV-Sonderzeichen werden korrekt gequotet, Zeichenfolgen mit Tabellenformel-Präfixen geschützt.
- Für den Projektbericht werden nun zusätzlich die in SQLite gespeicherten **Erstellungszeitpunkte** der Einzelbewertungen bereitgestellt. Keine neue Datenbankspalte / Migration notwendig.

## 3. EVA-Abgleich gegen Lastenheft v1.0, Abschnitt 4.7
- **EVA-01:** Schema-Editor, typisierte und gespeicherte benutzerdefinierte Felder – implementiert; in vorherigen Windows-Abnahmen geprüft.
- **EVA-02:** Studienart, Evidenzklassifikation, Produktbezug, methodische Qualität, klinische Relevanz, Einschlussentscheidung, Begründung und Status; feldspezifische Filter und Detaildatenexport – implementiert; Export in v0.15.8 erneut erweitert. Abschließende Windows-Abnahme der neuen Detail-CSV offen.
- **EVA-03:** Mehrere getrennte Bewertungen pro Referenz mit Bewerter/Datum und optionaler Projektzuordnung – implementiert und zuvor abgenommen.
- **EVA-04:** Keine automatische Ableitung von Evidenz- oder Qualitätsurteilen aus bibliografischen Daten; Bewertungen ausdrücklich als manuell ausgewiesen – implementiert. Inhaltliche fachliche Bewertung verbleibt beim Anwender.

## 4. Unverändert / Grenzen
- Bestehende Bibliothek, Bewertungsdaten, Schemata, Projekte, Konsenshistorie und klinisches Auditprotokoll bleiben bestehen.
- Der *Projektbericht* betrachtet das ausgewählte Projekt und ist nicht automatisch an jeden gleichzeitig gesetzten Feldfilter der Bewertungsübersicht gebunden.
- Vollständige Windows-GUI-Abnahme der neuen Bedienlogik ist noch durchzuführen.
- Kein neues, automatisch erzeugtes Evidenzurteil oder Bewertungsranking.
