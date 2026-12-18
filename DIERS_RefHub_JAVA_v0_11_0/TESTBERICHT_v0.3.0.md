# Testbericht – DIERS RefHub PWA v0.3.0

## Umgebung und Umfang

- Windows, Python 3.11; integrierter Playwright-Browser
- Keine lokalen produktiven Daten; ausschließlich synthetische Referenzen und ein synthetischer PDF-Anhang
- Frische v0.3.0-Origin-Prüfungen auf `127.0.0.1:8768`, `127.0.0.1:8769` und `127.0.0.1:8771`
- Geprüfter Schwerpunkt: lokale bibliografische Importe/Exporte, atomare Speicherung und Backup-Integrität

## Reproduzierbare lokale Prüfungen

Im Projektordner:

```powershell
py -3.11 build_pwa.py
py -3.11 -m unittest discover -s tests -p 'test_*.py' -v
py -3.11 tools\generate_parity_matrix.py
py -3.11 tools\package_release.py
```

| Prüfung | Ergebnis |
|---|---:|
| PWA-Build aus aktiver v0.16.6-Oberfläche | bestanden |
| Migrationstests | 4/4 bestanden |
| Paritätsmatrix | 71 Anforderungen erzeugt |
| ZIP-Prüfung | 328 Einträge; Integritätsprüfung bestanden; 327 Datei-Prüfsummen im Manifest |

Die Migrationstests verwenden synthetische Schema-7-Daten. Es wurde keine produktive Bibliothek migriert.

## Import- und Speicherprüfungen im Browser

- RIS über Textvorschau und über einen tatsächlichen `File`-Input importiert; Unicode-Autoren, Typ, DOI, Seiten und Quelldaten blieben erhalten.
- BibTeX importiert; Titel, Autoren, DOI und Journal wurden gespeichert. In der PWA wurde kein Crossref-/OpenAlex-Aufruf ausgeführt; die Vorschau meldete klar, dass fehlende Metadaten leer bleiben.
- PubMed-NBIB importiert; PMID, DOI, Journal, Seiten und mehrzeiliger Abstract wurden erhalten.
- EndNote Tagged importiert; Typ, Autoren, Journal, Keywords und DOI wurden übernommen.
- CSL-JSON mit ORCID und `_refhub`-Erweiterung importiert; Notizen, Tags, Lesestatus und benutzerdefinierte Felder blieben erhalten. Externe IDs wurden nicht als lokale RefHub-IDs übernommen.
- Wiederholter RIS-Import mit identischer DOI: als Dublette erkannt, keine neue Referenz und keine zusätzliche Revision.
- Mehrtab-Konflikt: Eine erfolgreiche lokale Speicherung wurde in einem zweiten Tab durch stale `baseRevision` mit HTTP 409 abgewiesen. Die abgewiesene Importreferenz wurde im veralteten Tab nicht in die Bibliothek übernommen; die bestätigte Änderung blieb im aktuellen Tab bestehen.
- Erfolgreiche Importe erhielten neue stabile IDs/Laufnummern und wurden nach dem IndexedDB-Commit in der Oberfläche angezeigt.
- Frischer leerer Browserzustand: Der lokale Arbeitsbereich liefert explizit fehlende Sammlungen; Exportprofile und Rechercheprotokoll initialisieren als Arrays. Export Studio, Recherche, Einstellungen und Bibliothek ließen sich ohne JavaScript-Fehler öffnen.

EndNote-XML, sehr große Importdateien, 1.500 Datensätze, PDF-Dateiauswahl als Importquelle und 100.000 Referenzen wurden nicht geprüft.

## Export- und Backup-Prüfungen im Browser

- CSV, TSV, RIS und BibTeX wurden als Browserdateien erzeugt und auf Dateiname, Inhalt und Datensatzanzahl geprüft.
- RIS-Export der aktuellen Auswahl enthielt genau den ausgewählten Datensatz.
- CSL-JSON-Export mit zwei Referenzen wurde geparst und wieder eingelesen. ORCID, private Notizen, Tags und Zusatzfelder blieben in der RefHub-Erweiterung erhalten; lokale interne RefHub-IDs waren nicht im CSL-Dokument vorhanden.
- Browserbackup mit drei Referenzen und synthetischem PDF erzeugt. PDF-Anhang entfernt und aus dem Backup importiert: Referenz-/Anhangszahl sowie SHA-256-Prüfsumme stimmten.
- Ein Backup mit absichtlich falscher PDF-Prüfsumme wurde abgewiesen. Referenzzahl, Revision und vorhandener Anhang blieben unverändert.
- DOCX-/PDF-Dokumentexport bleibt serverabhängig und ist in diesem PWA-Stand nicht portiert; diese Formate wurden nicht als bestanden gewertet.

## Vererbt aus v0.2.0, nicht erneut geprüft

Smart-/Combination-Group-Integrität, Service-Worker-Offline-Neustart, lokaler Gruppenbetrieb und der v0.2.0-Mehrtab-Gruppenkonflikt sind im [Vorversionsbericht](./TESTBERICHT_v0.2.0.md) dokumentiert. Sie wurden in diesem Schritt nicht erneut ausgeführt.

## Offene Anforderungen und Herkunftsgrenzen

- DOCX/PDF mit DOTX-Vorlagen, Exportprofile/Zielordner, Referenzzusammenführung, vollständige klinische und Word-Funktionen sowie Teamserver/ACL/Sync sind nicht umgesetzt.
- Externe Recherche und Volltextsuche sind nicht durch diesen Schritt aktiviert. Automatische Metadatenanreicherung für BibTeX ist in der Local-First-PWA deaktiviert.
- Mehrfach-PDF-Übernahme, große Datenmengen, Browser-Quoten/Eviction, parallele Benutzer und globale Offline-Netzwerkabschaltung wurden nicht geprüft.
- Das Originalmanifest listet 386 Dateien; 298 vorhandene Dateien stimmen nach CRLF-Normalisierung überein, 88 historische Tests fehlen. Das angekündigte vollständige v0.17.4-Quell-ZIP fehlt weiterhin. Offene Originalbefunde gelten nicht als behoben.

v0.3.0 ist ein technischer Entwicklungsstand, keine vollständige Funktionsparitäts-, Sicherheits- oder Produktfreigabe. Die Matrix weist den Stand je Anforderung aus.
