# Änderungsliste – DIERS RefHub PWA v0.3.0

## Versionslinie

- Separate Arbeitskopie des byte-identischen v0.2.0-Stands; v0.2.0, v0.1.0 und das Originalrelease bleiben unverändert.
- Die originale v0.16.6-Oberfläche bleibt Ausgangspunkt; kein provisorisches Import-/Export-Test-UI.
- PWA, Service-Worker-Cache und Importmeldungen sind auf v0.3.0 aktualisiert.
- Browser-Regressionsprüfungen deckten zwei Startfehler in den exportierten Workflow-Skripten auf: einen nicht escapten Apostroph in einer Build-Übersetzung und fehlende `null`-Werte für noch nicht gespeicherte Arbeitsbereiche. Beide Ursachen sind behoben; Export Studio, Recherche, Einstellungen und Bibliothek laden jetzt auf einem frischen Origin ohne JavaScript-Fehler.

## Lokaler bibliografischer Datenaustausch

- RIS, EndNote Tagged, PubMed-NBIB, BibTeX und CSL-JSON bleiben über die originale Importoberfläche erreichbar.
- BibTeX-Import fragt in der Local-First-PWA keine nicht vorhandenen Metadatenserver mehr ab. Unbekannte oder fehlende Angaben bleiben offen und werden nicht ergänzt oder erfunden.
- Neue Importdatensätze werden vor dem Speichern auf DOI/PMID und ähnliche Titel geprüft. Eindeutige Dubletten werden übersprungen; mögliche Dubletten bleiben zur Prüfung zurückgestellt.
- Importbatches werden mit einer Basisrevision atomar in IndexedDB geschrieben. Erst nach bestätigtem Commit wird die Oberfläche aktualisiert. Ein stale Tab erhält HTTP 409, ohne dass seine Importdaten in den lokalen Zustand übernommen werden.
- CSL-JSON exportiert keine lokalen RefHub-IDs mehr. Die optionale `_refhub`-Erweiterung erhält unterstützte Zusatzfelder wie Notizen, Tags, ORCID und typisierte Felder.
- CSV, TSV, RIS und BibTeX werden clientseitig heruntergeladen; CSL-JSON- und Browserbackup-Export bleiben lokal.
- Browserbackups enthalten Bibliothek, Arbeitsbereich, Einstellungen und PDF-Anhänge samt SHA-256-Prüfsummen. Eine fehlerhafte Anhangsprüfsumme bricht den Import vor der IndexedDB-Transaktion ab.

## Grenzen dieses Releases

- CSV/TSV enthalten die definierten bibliografischen Basisspalten; für vollständige RefHub-Zusatzfelder sind CSL-JSON mit `_refhub` oder das Browserbackup vorgesehen.
- DOCX-/PDF-Dokumenterzeugung, Exportvorlagen und lokale Zielordner sind weiterhin nicht angebunden; die entsprechenden serverabhängigen Exportpfade bleiben in dieser PWA nicht verfügbar.
- EndNote-XML, PDF-Dateiauswahl als Importquelle, 5-MB-/1500-Datensatz-Grenzen, große Datenmengen und parallele Schreiblast wurden nicht vollständig browserseitig abgenommen.
- Teamserver, ACL/Sync, Recherche-/Volltextconnectoren, klinische Workflows und Word-Integration bleiben offen.
- Die Quellenlücke mit 88 fehlenden historischen Tests und dem nicht vorhandenen vollständigen v0.17.4-Archiv besteht fort.
