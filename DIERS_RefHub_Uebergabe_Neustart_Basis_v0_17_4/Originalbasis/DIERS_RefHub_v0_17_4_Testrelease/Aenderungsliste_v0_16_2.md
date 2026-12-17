# DIERS RefHub v0.16.2 – Änderungsliste

**Basis:** vollständiges v0.16.1-Release. v0.15.9 bleibt eingefroren. SQLite-Schema 7 unverändert. Keine Migration und keine Änderung der bibliografischen Daten durch das Add-in.

## Neu
- Nativer Windows-COM-Add-in-Quellcode (C#, .NET Framework 4.x) mit RibbonX-Registerkarte `DIERS RefHub`: Zitat einfügen, Aktualisieren, Zitierstil.
- Lokaler WinForms-Suchdialog: Titel/Autor/Jahr/DOI, Mehrfachauswahl, persistente Auswahl während mehrerer Suchen, Entfernen aus Auswahl. Maximal 100 Treffer je Suche und 100 Quellen pro Gruppe.
- Dokumentbezogener CSL-Stildialog: APA 7, Vancouver, Nature, Elsevier Harvard, weitere lokale eigenständige In-Text-Stile.
- Persistente Einzel-/Gruppenmarker und Bibliografiemarker; Dokumentvariable für Stil und längere Zitationsgruppen. Gemeinsame Neuberechnung bei Einfügen, Stilwechsel und manuellem Aktualisieren; Bibliografie aus tatsächlich zitierten Quellen.
- Neue Python-Formatierungsschicht: Pandoc-AST zu Text-Runs mit Kursiv/Fett/Hoch-/Tiefstellung/Kapitälchen/Durchstreichung; normalisierte Bibliografie-Absatzoptionen. Word-COM-Zuweisung implementiert, praktische Darstellung noch nicht geprüft.
- Read-only Word-API erhält zusätzliche strukturierte Formatierungsdaten und Host-Validierung zusätzlich zu bisheriger Origin-Prüfung.
- Per-user Windows-Build-/Registrierungsskript, Reflection-/Ribbon-XML-Smoke-Test nach Build, Deinstallation, Bedienungs-/Abnahmeanleitung. Keine globale Änderung von Makro-/Trust-Center-Einstellungen.

## Geändert / bewusst begrenzt
- Versionslinie auf 0.16.2; bestehende Tests gegen aktuelle HTML-Datei und Dienstversion aktualisiert. Alte PowerShell-Prototyp-Befehle deaktiviert, um Gruppenmarker nicht zu beschädigen.
- COM-Änderungen in Undo-Gruppe; ungültige/mangelhafte Referenzen werden vor Dokumentänderung abgewiesen. Geschützte Dokumente, Änderungsverfolgung, verschachtelte/überlappende Felder und Zitationen außerhalb des Haupttexts nicht unterstützt.
- Kein externes Hosting; native Windows-spezifische Lösung bewusst statt Office.js gewählt. Keine Änderung des bestehenden statischen Export-/Clinical-Codes außer Versionskennung.

## Offen
Windows-C#-Kompilierung, Registrierung, Word-Start und native Dokument-/Formatierungsabnahme; kein vorgefertigtes DLL-Binary. Automatische ereignisbasierte Aktualisierung, Editieren bestehender Gruppen, sichere Bibliotheksbindung/Offline-/Kopierkonflikte, vollständige transaktionale Absicherung, zusätzliche Authentifizierung, konsolidierter Installer inkl. Pandoc. Dialoge zunächst deutsch. Keine produktive Freigabe. Details: README_WORD_v0_16_2.md und Testbericht.
