# Word-Integration v0.16.1 — CSL-Engine

Diese Version enthält eine getestete, lokale CSL-Verarbeitung, aber noch kein abnahmefähiges Word-Add-in. Die PowerShell-COM-Brücke ist weiterhin ein experimenteller Windows-Prototyp und schreibt die CSL-Ausgabe als Klartext. Kursivschrift, Hochstellung, hängende Einzüge, kombinierte Zitationsmarker und automatische Word-Ereignisse sind noch nicht vollständig in Word integriert. Keine produktiven Manuskripte mit dieser Brücke bearbeiten.

## Voraussetzungen (nur für die neue CSL-Funktion)
- RefHub regulär mit Python starten. Die übrigen RefHub-Funktionen brauchen Pandoc nicht.
- Pandoc 3.x lokal installieren: https://pandoc.org/installing.html — getestet wurde Version 3.1.11.1 unter Linux. Der Windows-Installer ist NICHT Bestandteil dieses ZIPs; Installation und Windows-Kompatibilität sind noch nicht abgenommen.
- `pandoc --version` in einer neuen Eingabeaufforderung prüfen. Falls Pandoc nicht im PATH liegt, kann vor dem RefHub-Start die Umgebungsvariable `REFHUB_PANDOC` auf die vollständige EXE-Datei gesetzt werden.
- Die experimentelle Word-Brücke benötigt Word Desktop und Windows PowerShell 5.1. Eine manuelle Abnahme ist in diesem Release nicht erforderlich.

## Stile
APA 7, Vancouver, Nature, Elsevier Harvard liegen in `Word_Integration/styles/`. Zusätzliche eigenständige In-Text-CSL-Dateien mit Bibliografie können in diesem Ordner abgelegt werden. Der Dateiname ohne `.csl` dient als Stil-ID (Buchstaben, Ziffern, Bindestrich, Unterstrich). Abhängige und Fußnotenstile werden noch nicht unterstützt. Der Stil bestimmt die CSL-Lokalisierung. Es gibt keinen Netzwerkabruf von Stilen.

Die mitgelieferten Stile stammen aus der lokal verfügbaren TeX-Live-CSL-Stilsammlung und enthalten unveränderte Autoren-, Versions-, Quellen- und Lizenzangaben (CC BY-SA 3.0). Pandoc ist ein separater GPL-lizenzierter Prozess; kein Pandoc-Binary wird mitgeliefert. Weitere Angaben: https://pandoc.org/ und https://creativecommons.org/licenses/by-sa/3.0/.

## Lokale API
`GET /api/word/live/references` liefert verfügbare Stile und Suchergebnisse. `POST /api/word/live/render` akzeptiert beispielsweise `{"ids":["ref-a",["ref-a","ref-b"],"ref-b"],"style":"apa"}`. Jede Position ist eine Zitationsgruppe; die Bibliografie wird ausschließlich daraus gebildet. Die Antwort enthält positionsbezogene `citationClusters`, `bibliographyEntries` und deren Pandoc-AST-Formatierung. Fehlende Referenzen oder ungültige Stile brechen vor Ausgabe ab. Keine SQLite-Schreibvorgänge; nur die benötigten bibliografischen Angaben werden vorübergehend lokal an Pandoc übergeben. Die temporären Dateien werden regulär nach Prozessende gelöscht. Die bisherigen Vorschauformate bleiben für Prototyp-Dokumente kompatibel.

## Offene Aufgaben
Word-Ribbon/Add-in, native Rich-Text-Formatierung, Mehrfachzitate im selben Word-Marker, Dokument-/Bibliotheksbindung, automatische Aktualisierung und transaktionale Dokumentänderungen, sichere lokale Authentifizierung, Word-/Windows-Abnahme und Dependency-Installer. Die bisherige COM-Brücke wurde nicht in Word ausgeführt.
