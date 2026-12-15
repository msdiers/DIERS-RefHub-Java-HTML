# DIERS RefHub v0.16.6 – Änderungsliste

Verbindliche Basis: v0.16.5 (2/2 Windows-UX-Prüfungen bestanden). Keine Änderung am SQLite-Schema 7 oder an der bestehenden Bibliotheks-/Clinical-Evaluation-Funktionalität.

- Neue Word-Verwaltung über den bisherigen Zitierstildialog: Online-Suche, Installation, lokaler CSL-Import, Liste installierter Stile, Entfernen aus der Liste. Stilnamen aus CSL-Metadaten werden im bisherigen Hauptdialog angezeigt.
- Offizielles CSL-GitHub-Repository als Quelle; Dateinamen-/Journal-Slug-Suche mit max. 100 Treffern und einstündigem Prozess-Cache. Abhängige Stile werden auf eigenständige Stile aufgelöst, inklusive Locale-Übernahme; unzulässige Elternadressen, Zyklen, zu große Dateien und nicht kompatible Fußnotenstile werden abgewiesen.
- Strukturprüfung und exemplarischer echter Pandoc-citeproc-/Word-Run-Test vor Installation (keine vollständige CSL-Schemavalidierung).
- Persistenter `CitationStyles`-Ordner im RefHub-Datenverzeichnis; unveränderliche inhaltsbasierte Kennungen, Original und aufgelöste Datei. Ausblenden statt Löschen zum Erhalt älterer Word-Dokumente. Grundstile geschützt. Keine automatische Aktualisierung installierter Stile; geänderte Versionen werden separat gespeichert.
- Neue lokale JSON-POST-Schnittstelle mit Host-/Origin-/Content-Type-Prüfung. Keine Übertragung von bibliografischen Daten an den Online-Katalog.
- Bestehende CSL-Renderlogik um dauerhaften Stilordner und Validierungspfad erweitert; Word-Ribbon und übrige Funktionen unverändert. Keine internen CSL-Editoren (B/C), keine Fußnotenfunktion.
- Versionen, Installations-/Startdateien, Tests, Dokumentation aktualisiert; Test-CSL im ZIP.

Grenzen: Suche nach Dateinamen statt Vollmetadaten, keine Live-Netzwerk-/Windows-Verifikation in der Entwicklungsumgebung, synchrone Verwaltungsaktionen, CSL-Dateien zusätzlich zum SQLite-Backup sichern. Siehe Word_Integration/README_WORD_v0_16_6.md und Testbericht.
