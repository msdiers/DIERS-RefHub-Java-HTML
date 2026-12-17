# DIERS RefHub v0.15.0 – Änderungsliste

**Basis:** freigegebene v0.14.20 · **Meilenstein:** Klinische Literaturbewertung · **Datum:** 01.12.2026

## Neu
1. **Clinical Evaluation:** separater Navigationsbereich für wissenschaftliche und klinische Literaturbewertungen.
2. **Bewertungsschemata (EVA-01):** eigene, benannte Schemas mit 1–30 typisierten Feldern (Text, Zahl, Datum, Ja/Nein, Auswahl). Felddefinitionen werden über einen JSON-Editor eingegeben. Es gibt eine vorkonfigurierte klinische Feldliste. Bereits für Bewertungen verwendete Schemas können nicht unbeabsichtigt überschrieben werden.
3. **Klinische Felder (EVA-02):** Studienart, Evidenzniveau/Klassifikation, Produktbezug, methodische Qualität, klinische Relevanz, Einschluss/Ausschluss, Begründung und Status. Alle Felder sind **manuelle** Einträge. Filter der Bewertungsübersicht: Schema, Status, Einschlussentscheidung und Volltextsuche über Bewerter, Referenztitel und Bewertungswerte. CSV-/JSON-Export der gefilterten Einträge.
4. **Unabhängige Bewertungen (EVA-03):** mehrere Bewertungen für dieselbe Referenz, jeweils mit Bewerter, Schema, Erstellungs- und Änderungszeit; Bearbeitung einer Bewertung verändert nicht die anderen.
5. **Kennzeichnung manueller Urteile (EVA-04):** keine automatische Evidenz- oder Qualitätsklassifikation anhand von DOI, Abstract oder bibliografischen Angaben. Exporte enthalten das Feld `source: manual`.
6. **SQLite-Migration:** Schema 3 → 4, neue Tabellen `evaluation_schemas` und `clinical_evaluations`; vor der Migration wird eine geprüfte Datenbanksicherung unter `Backups` angelegt.
7. **Lokale Schnittstellen:** `GET/POST /api/evaluation/schemas` sowie `GET/POST /api/evaluation/assessments` mit Eingabevalidierung und Origin-Prüfung.

## Unverändert
- Bibliotheks- und Gruppenverwaltung, Research Hub, Full Text Finder, Export Studio, vorhandene PDFs und bibliografische Felder.
- Keine Änderungen oder automatische Ergänzung von Literaturangaben auf Basis klinischer Bewertungen.

## Bekannte Grenzen des ersten 0.15-Entwicklungsstandes
- Das Schema wird aktuell technisch über **JSON** bearbeitet, noch nicht in einem grafischen Feldeditor.
- Bewerternamen werden manuell angegeben. Eine authentifizierte Team-/Rollenverwaltung ist für den späteren Teamserver vorgesehen.
- Einzelne klinische Felder haben noch keinen eigenen feldspezifischen Suchoperator; die Suche umfasst aber sämtliche Bewertungswerte.
- Neue Bewertungsoberfläche ist vorerst englischsprachig; die bestehende DE/EN-Umschaltung wird dafür noch ausgebaut.
- Die isolierte Browserprüfung verwendet eine simulierte API; echte Backend-HTTP-Tests wurden separat durchgeführt. Die abschließende Windows-Abnahme ist offen.
