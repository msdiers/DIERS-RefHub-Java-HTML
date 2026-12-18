# Testbericht – DIERS RefHub PWA v0.4.0

## Umgebung

- Windows, Python 3.11 und integrierter Playwright-Browser
- Lokaler statischer Testserver auf `127.0.0.1`; keine lokale RefHub-Backendinstanz
- Für klinische Tests ausschließlich synthetische Bibliotheks-/Bewertungsdaten; nach dem Lauf bereinigt
- Für Live-API-Prüfungen wurde die generische öffentliche Suchphrase `gait analysis` verwendet, keine privaten Referenzdaten

## Build und vorhandene Tests

Im Projektordner:

```powershell
py -3.11 build_pwa.py
py -3.11 -m unittest discover -s tests -p 'test_*.py' -v
py -3.11 tools\generate_parity_matrix.py
py -3.11 tools\package_release.py
```

| Prüfung | Ergebnis |
|---|---:|
| Build aus Originaloberfläche | bestanden; Ausgabe v0.4.0 |
| Vorhandene Python-Migrationstests | 4/4 bestanden |
| Lokale Recherche-/Bewertungs-API | Browserprüfung bestanden |

Die vorhandenen Python-Tests prüfen die Schema-7-Migration und nicht die neuen Browserendpunkte. Dafür wurden die Endpunkte direkt im Browser über den lokalen PWA-Adapter geprüft.

## Recherche- und Volltextprüfung im Browser

- Je ein Datensatz wurde über PubMed, Europe PMC und OpenAlex abgefragt und als normalisiertes Ergebnis zurückgegeben (HTTP 200).
- Eine Trefferbegrenzung oberhalb des unterstützten Limits wurde mit HTTP 400 abgewiesen.
- Eine DOI-Suche in OpenAlex/Crossref lieferte vier Fundstellen, ohne Providerwarnung; DOI-Landing-Link war enthalten. Fundstellen wurden nicht als gültige Downloads/Rechte geprüft.
- Eine Nulltreffer-Suche wurde im Research Hub als abgeschlossen protokolliert; der lokale Suchlauf blieb nach einem Seitenreload erhalten.
- Nicht simuliert: Provider-Ausfall, Rate-Limit, Timeout, Fortsetzung über 1.000 Ergebnisse sowie kompletter Mehrfachimport in Gruppen.

## Klinische Bewertung im Browser

- Ein synthetisches Schema mit erforderlichen Auswahl- und Textfeldern wurde gespeichert; ungültiger Pflichtfeldwert wurde mit HTTP 400 abgewiesen.
- Zwei unabhängige Bewertungen derselben Referenz blieben getrennt, waren nach Reload weiterhin in IndexedDB vorhanden und wurden im Projektbericht als vergleichbar mit abweichender Einschlussentscheidung ausgewiesen.
- Expliziter Konsens ließ sich speichern und überarbeiten; die Änderung erzeugte einen Verlaufseintrag.
- Löschen einer Bewertung erzeugte einen Audit-Snapshot mit Bewerterdaten.
- Browserbackup enthielt den klinischen Datensatz; Export, Import und erneutes Lesen aus IndexedDB lieferten denselben synthetischen Bewertungsdatensatz.
- Ein SQLite-tabellenförmiges Schema-7-Migrationspaket wurde in die klinischen API-Routen übernommen.
- Ungültiges JSON in migrierten Bewertungswerten wurde vor dem Commit abgewiesen; bereits vorhandene klinische Daten blieben unverändert.
- Ein Browserbackup mit doppelter Schema-ID wurde abgewiesen; die vorhandene Bewertung blieb erhalten.
- Der optionale Navigationsbereich ließ sich einschalten; die Clinical-Evaluation-Ansicht lud ohne Fehler und zeigte den lokalen Leerzustand.
- Synthetische Bibliotheks- und klinische Daten wurden im Anschluss entfernt.

Nicht geprüft: gesamter Schemaeditor über alle Typen/30 Felder, CSV-/HTML-Exportvarianten, komplexe Filterkombinationen sowie Mehrtab-Schreibkonflikte im klinischen Store.

## Nicht abgenommen / bekannte Grenzen

- Automatischer PDF-Abruf, Vorschau, PDF-Identitätsprüfung und persistente Volltextfundstellen sind nicht portiert. Manuelle PDF-Anhänge bleiben verfügbar.
- PMID-/Titelsuche für Volltexte, PDF-Textsuche/OCR, Recherche-Batchimport mit Gruppenziel und fehler-/limitabhängiges Providerverhalten brauchen weitere Prüfung.
- Klinische Bewertungen sind lokale manuelle Aufzeichnungen ohne Team-ACL oder manipulationssicheres Audit.
- DOCX/PDF-Dokumenterzeugung, Teamserver/Sync, Word-Integration und vollständige Parität sind offen.
- Das vollständige v0.17.4-Archiv und 88 historische Tests waren im Arbeitsstand nicht vorhanden; diese Provenienzlücke bleibt offen.

v0.4.0 ist ein Entwicklungsstand. Die einzelnen Anforderungsstände und Evidenzgrenzen stehen in [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv).
