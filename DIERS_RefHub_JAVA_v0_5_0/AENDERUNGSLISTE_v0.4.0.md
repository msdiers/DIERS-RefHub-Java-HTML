# Änderungsliste – DIERS RefHub PWA v0.4.0

## Versionslinie

- Eigenständige Kopie von v0.3.0; v0.3.0, v0.2.0, v0.1.0 und das Originalrelease bleiben unverändert.
- Die originale v0.16.6-Oberfläche bleibt erhalten. Recherche und klinische Bewertung verwenden keine provisorische Ersatzoberfläche.
- Der Service Worker cached weiterhin nur die lokale App-Shell, nicht externe Datenbankantworten.

## Recherche und Volltextfundstellen

- PubMed, Europe PMC und OpenAlex sind über offizielle öffentliche JSON-/XML-Schnittstellen verbunden. Suchsyntax wird nicht stillschweigend umformuliert; Anbieterfehler, Limits und Zeitüberschreitungen werden als Fehlerantworten angezeigt.
- Suchresultate werden auf die vorhandenen bibliografischen Felder abgebildet und können über den bestehenden Rechercheablauf in die lokale Bibliothek übernommen werden.
- Reproduzierbare Suchläufe bleiben mit Quelle, Suchbegriff, Zeit, Ergebniszahlen, Filtern und Fortsetzungsstatus im lokalen IndexedDB-Arbeitsbereich gespeichert.
- Google Scholar und ResearchGate bleiben Browserlinks; es gibt kein Scraping und keinen Zugriff auf Nutzerkonten.
- Full Text Finder ruft DOI-basierte OpenAlex-/Crossref-Metadaten ab und zeigt Fundstellen, Quelle sowie verfügbare Versions-/Lizenzhinweise. Die Links sind nicht als geprüfter Zugriff oder Nutzungsrecht ausgewiesen.
- Rechtmäßig heruntergeladene PDFs können manuell zugeordnet werden. Automatischer PDF-Abruf, Vorschau, Quellenidentitätsprüfung, PMID-/Titelsuche und persistente Fundstellenprotokolle sind nicht portiert.

## Klinische Bewertung

- Typisierte, benannte Bewertungsschemata mit 1–30 Feldern werden lokal validiert und gespeichert. Verwendete Schemata werden archiviert statt überschrieben.
- Mehrere manuelle Bewertungen einer Publikation bleiben unabhängig. Erforderliche Werte, Zahl-, Datum-, Auswahl- und Textwerte werden geprüft.
- Projekte, manuelle Konsensentscheidungen, Konsenshistorie, projektbezogene Berichte und ein lokales Audit-Snapshot beim Löschen einer Bewertung sind angebunden.
- Berichte zählen und vergleichen manuell erfasste Daten. Automatische Evidenz- oder Qualitätsurteile aus bibliografischen Metadaten gibt es nicht.
- Browserbackups enthalten klinische Schemata, Projekte, Bewertungen, Konsens- und Auditdaten; ältere Backups ohne diesen Abschnitt löschen vorhandene klinische Daten nicht.
- Klinische Tabellen aus einem Schema-7-Migrationspaket werden beim Browserimport in den klinischen IndexedDB-Arbeitsbereich überführt.

## Grenzen dieses Releases

- Recherchebatch-Import in benannte Gruppen, vollständige Providerfehler-/Limit-Abnahme und die Auswirkungen der jeweiligen Nutzungsbedingungen sind nicht abschließend geprüft.
- Volltextsuche ist auf DOI begrenzt; PDF-Inhaltssuche/OCR, Downloadvorschau, verifizierte Identität, Duplikaterkennung und persistente Quellenhistorie fehlen.
- Teamserver, ACL/Sync, klinische Teamrollen, Word-Integration, DOCX-/PDF-Dokumenterzeugung, Exportvorlagen und Referenzzusammenführung bleiben offen.
- Der Quellstand enthält weiterhin nicht das vollständige angekündigte v0.17.4-Archiv; 88 historische Testdateien fehlen.
