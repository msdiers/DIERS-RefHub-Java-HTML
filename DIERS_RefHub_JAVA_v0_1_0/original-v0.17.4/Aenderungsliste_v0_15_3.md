# DIERS RefHub v0.15.3 – Änderungsliste

**Basis:** v0.15.2; **Bereich:** Klinische Literaturbewertung.

| Funktion | Änderungen |
|---|---|
| Bewertungsverwaltung | Neue Aktion **„Bewertung löschen“** pro Eintrag; Bestätigungsdialog; gezieltes Löschen ausschließlich des gewählten Datensatzes |
| Nachvollziehbarkeit | Lösch-Snapshot inklusive ID, Referenz, Schema, Bewerter, Feldwerten und Zeitstempeln in neuer SQLite-Tabelle `clinical_audit`; Export über **Auditprotokoll als JSON** |
| Klinische Filter | Schemafeld-Selektor mit feldbezogener Eingabe; Operatoren *Enthält*, *Ist gleich*, *Größer als*, *Kleiner als*; zusammen mit bestehenden Filtern nutzbar |
| Berichte | **HTML-Bericht herunterladen** mit Titel, Schema, Bewerter, Aktualisierungsdatum und individuellen Feldwerten; berücksichtigt die aktuelle Filterauswahl; druckbares Layout |
| Zweisprachigkeit | DE/EN-Beschriftungen für neue Aktionen, Filter und Bericht |
| Datenbank | Schema 5 → 6, automatische Sicherung vor Migration; zusätzliche Audit-Tabelle, vorhandene Bewertungen unverändert |

**Unverändert:** Bibliotheks- und Gruppenverwaltung, bestehende Schemata, unabhängige Bewerter, vorhandene CSV-/JSON-Exporte und die zuletzt abgenommenen Funktionen von v0.15.2.

**Grenzen:** Das Auditprotokoll ist lokal, nicht kryptografisch manipulationssicher und ersetzt keine validierte regulatorische Audit-Trail-Lösung. Löschen entfernt die Bewertung aus der aktiven Übersicht, aber nicht ihre revisionsbezogene Snapshot-Kopie aus dem Auditprotokoll. HTML-Berichte sind manuelle Forschungsdokumente, keine automatisch erstellten Qualitäts- oder Evidenzurteile.
