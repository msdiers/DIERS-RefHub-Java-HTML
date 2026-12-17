# DIERS RefHub v0.16.6 – Citation Style Management

Basis: v0.16.5, vom Nutzer funktional und optisch abgenommen (2/2 UX-Prüfpunkte). Option A plus lokaler CSL-Import; kein eigener XML- oder grafischer Stil-Editor. SQLite-Schema weiterhin 7.

## Installation
Wie bei v0.16.5: Word und RefHub schließen, Bibliothek sichern, ZIP in einen neuen Ordner entpacken; `Word_Integration/Word_Addin_installieren.bat` ausführen. Pandoc 3.x muss lokal verfügbar sein. RefHub und Word starten. Dienst und Add-in müssen dieselbe Version haben. Die bestehenden Einschränkungen in README_WORD_v0_16_5.md bleiben bestehen. Die Piktogramme und Automatik wurden nicht verändert.

## Bedienung
In Word: DIERS RefHub > Zitierstil > Weitere Stile / Verwaltung.
- Online: mindestens zwei Zeichen eingeben (z. B. `nature biotechnology`), Suchen, Treffer auswählen und installieren. Suche nach Repository-Dateinamen/Journal-Slugs (nicht vollständigen Journal-Metadaten oder ISSN); höchstens 100 Treffer. Der öffentliche GitHub-Katalog wird pro Dienstprozess eine Stunde im Speicher zwischengespeichert. Internetzugriff auf api.github.com und raw.githubusercontent.com erforderlich. Bei fehlender Verbindung steht der lokale Import als Alternative zur Verfügung.
- Import: UTF-8-CSL-Datei (max. 2 MB) auswählen. Unabhängige In-Text-Stile mit Bibliografie werden akzeptiert, wenn XML-Struktur und exemplarischer Pandoc-/Word-Formatierungstest bestehen. Abhängige Stile werden über einen gebündelten Elternstil oder aus dem offiziellen CSL-Repository aufgelöst (unterstützte Eltern-URI: Zotero/CSL-Stil-URLs). Das default-locale des abhängigen Stils wird berücksichtigt. Keine automatische Auflösung beliebiger URLs. Fußnotenstile und Stile ohne Bibliografie werden abgewiesen. Keine vollständige CSL-Relax-NG-Schema-/Publikationsvalidierung; jedes Journal-Format sollte fachlich geprüft werden.
- Nach Schließen des Verwaltungsfensters erscheinen installierte Stile im vorhandenen Auswahldialog. Stil auswählen, automatische Vorschau abwarten, übernehmen.
- Entfernen: Nicht mehr benötigte heruntergeladene/importierte Stile aus der Auswahlliste entfernen. Dateien bleiben absichtlich erhalten, damit bestehende Word-Dokumente weiterhin aktualisierbar sind. Ein bereits im Dokument aktiver ausgeblendeter Stil bleibt dort auswählbar. Grundstile werden nicht entfernt. Identischer erneuter Import aktiviert den Stil wieder. Ein geänderter Stil erhält eine neue Kennung und überschreibt alte Dokumentstile nicht.

## Datenspeicherung
`CitationStyles` im dauerhaften RefHub-Datenordner: aufgelöste CSL-Datei, ursprüngliche XML-Datei und JSON-Metadaten. Bei Sicherung/Übertragung auf andere Rechner diesen Ordner zusätzlich mitnehmen. Nicht Bestandteil des SQLite-Backups. Bereits manuell im Programmordner abgelegte CSL-Stile bleiben verwendbar; bei zukünftigen Release-Wechseln sollten eigene Stile über die neue Importfunktion in den dauerhaften Datenordner übernommen werden. Keine Referenz- oder PDF-Änderungen. Bereits installierte Stile können offline gerendert werden; der lokale Dienst und Pandoc bleiben erforderlich.

## Windows-/Word-Abnahme (Testkopie)
1. Suche nach `nature biotechnology` (oder einem anderen bekannten Journal). Installiere einen Treffer, schließe die Verwaltung und wähle den Stil im Hauptdialog aus. Automatische Vorschau und Stilübernahme prüfen. Nach Neustart von RefHub/Word bei unterbrochener Internetverbindung erneut aktualisieren. Die aufgelöste Stildatei muss lokal verfügbar bleiben.
2. Importiere `tests/fixtures/refhub-test-style.csl` (absichtlich als Teststil gekennzeichnet, basiert auf dem mitgelieferten APA-Stil). Verwende ihn in einem Testdokument, entferne ihn aus der Auswahl und stelle sicher, dass das Dokument nach Neustart weiterhin mit dem ausgeblendeten Stil aktualisiert werden kann. Erneuter Import soll ihn wieder sichtbar machen. Kein produktiver Einsatz dieses Teststils.

## Grenzen
Kein C#-Compiler/Word in der Testumgebung; Add-in-Build, UI und tatsächlicher Internetabruf offen. Netzwerkanfragen im Verwaltungsdialog laufen synchron (Word kann während eines Abrufs bis zum Timeout blockieren). Suchkatalog nur Dateinamen, nicht vollständige Journal-/ISSN-Metadaten. In-Text-Formatierung weiterhin auf unterstützte Word-Formatierungsmerkmale begrenzt; CSL-Testimport ist keine Garantie für sämtliche Formatierungsvarianten. Keine Änderung der dokumentierten Grenzen des Word-Milestones aus v0.16.4/5.
