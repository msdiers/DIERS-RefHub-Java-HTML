# Änderungsliste v0.16.3

## Basis und Freigabe
v0.16.2 unverändert als Ausgangsrelease; Windows-/Word-Abnahme durch Nutzer am 07.12.2026: Installation, Einfügen, Stilwechsel, Aktualisierung/Persistenz jeweils bestanden.

## Neu
- Ribbon: Zitat bearbeiten, Automatik an/aus. Bestehende Quellen im Auswahlkorb vorbefüllt; Editieren einer kopierten Gruppe erzeugt neue Cluster-ID.
- Word-UI-Timer mit stabilitätsbasierter Änderungserkennung und dokumentbezogenem Schalter; geordnete Feldsignatur persistent, normale Prosaänderungen allein lösen keine Neuberechnung aus. Haupttext, aktives Dokument, keine Änderungsverfolgung/Schutz. Auswahl im verwalteten Feld verhindert automatische Bearbeitung; Versuch zur Cursorerhaltung.
- Persistente Bibliotheks-UUID in vorhandener SQLite-Tabelle `app_state`, Dokumentvariable `RefHubLibraryId`, einmalige Bestätigung für Alt-Dokumente. Suche und Rendering prüfen UUID; keine neue Schema-Version.
- ID-basierte Suche für Vorbefüllung, Validierung vor Mutation; Abweisung fehlender Referenzen, falscher Bibliothek, gesperrter Bibliografie, ungültigem Layout.
- Automatik-Suspendierung nach gemeldetem COM-Schreibfehler, Statusmeldung bei automatischem Fehler, manuelle Wiederholung. Undo-Gruppe bleibt erhalten; kein garantierter Rollback.
- Versionskennung/HTML/Launcher/Installer/Testverweise 0.16.3; gleichbleibende COM-Klassen-ID. Neue Anleitung.

## Grenzen
Word-COM-Quellcode implementiert, hier nicht kompiliert/ausgeführt; Timer, Cursor, Undo und Dialoge erfordern Windows-Abnahme. Automatik überwacht nur Dokumentfelder im aktiven Dokument, nicht Metadatenänderungen oder Speichereignisse. Synchroner lokaler API-Aufruf kann Word blockieren. Dokumentübergreifendes Kopieren und Offline-Snapshots nicht unterstützt. Fehlende Bibliotheksbindung kann nur bewusst bestätigt werden; SQLite-Dateikopien haben dieselbe Kennung. Keine kryptografische Dienstidentität. Installer-Konsolidierung/Pandoc-Integration und finale Anforderungsprüfung für v0.16.4 vorgesehen. Details siehe README_WORD_v0_16_3.md.
