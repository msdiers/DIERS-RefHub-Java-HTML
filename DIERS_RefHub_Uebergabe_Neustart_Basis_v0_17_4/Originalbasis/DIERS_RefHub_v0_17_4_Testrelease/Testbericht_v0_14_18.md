# DIERS RefHub v0.14.18 – Testbericht und Abnahmestand

**Datum:** 01.12.2026  
**Basis:** v0.14.17  
**Release:** gebündelte UI-/Sprach- und Exportumfang-Korrektur; **Windows-Endabnahme ausstehend**.

## 1. Änderungen

1. **Expliziter Referenzumfang im Export Studio:** „Gesamte Bibliothek“, „Ausgewählte Referenzen“ und bei aktivem Profil „Exportprofil: …“. Die Vorschau und Downloads verwenden dieselbe Auswahl; bei einer leeren manuellen Auswahl wird **nicht** stillschweigend die komplette Bibliothek verwendet. Die Auswahl des aktiven Profils wird beim Anwenden und Ausführen wirksam.
2. **EN-Lokalisierung:** Mehr als 100 zusätzliche/ergänzte Übersetzungszuordnungen und dynamische Muster, insbesondere für Referenzbearbeitung, eigene Felder, Detailbereich, DOI-Import, „Weitere Importoptionen“, Research Log, Full Text Finder, Fundstellen, Word-Vorlagen und Export Studio. Bibliografische Vorschautexte und Nutzerinhalte werden nicht pauschal übersetzt.
3. **Dark-Mode-Kontrast:** Der zuvor helle Kopfbereich des Referenzeditors wird nun dunkel mit kontrastreicher heller Schrift dargestellt. Auf dunklem Untergrund werden Fundstellenlinks heller und unterstrichen; Datenqualitätskarten erhalten bessere Kontraste.
4. **Versionskonsistenz:** HTML-Titel, Anzeige, lokaler Dienst `/api/health`, Start-Batch und Regressionstests auf v0.14.18 aktualisiert.

## 2. Tatsächlich ausgeführte Tests

- **180/180 Python-Unittests bestanden**, einschließlich Server- und SQLite-Integrationsprüfungen.
- **56/56 JavaScript-Testskripte bestanden**, einschließlich eines **neuen Exportumfang-Regressionstests** (Gesamtbibliothek / leere Markierung / ausgewählte Referenz / dynamisches Gruppenprofil).
- **JavaScript-Syntaxprüfung mit Node.js bestanden**, Python-Modul kompilierbar.
- **Isolierte Chromium-GUI:** Start ohne JS-Seitenfehler, Wechsel DE→EN→DE, Exportumfang-Auswahl in Englisch und Deutsch, leere Vorschau bei null markierten Referenzen, übersetzte Exchange-Beschriftung. Bibliothek/Research Hub/Full Text Finder/Export Studio/Einstellungen auf erkennbare deutsche Resttexte in den Standardansichten geprüft.
- **Isolierte Chromium-Dialogprüfung:** Bearbeitung einer Referenz auf Englisch, „My reference management“, „Personal notes“, weiterer bibliografischer Bereich und „Save changes“ vorhanden. Dark-Mode-Kopfbereich mit berechneter Hintergrundfarbe rgb(32,50,67) und Textfarbe rgb(240,247,252). Keine JS-Seitenfehler.
- **ZIP-Integrität:** wird bei Paketierung durch `ZipFile.testzip` geprüft.

**Testgrenzen:** Die Browserprüfung wurde in einer isolierten Chromium-Seite mit simulierten API-Antworten durchgeführt, weil direkte lokale Browsernavigation administrativ blockiert war. Kein echter Windows-/Word-End-to-End-Test in dieser Laufumgebung. Die systematische Abdeckung *aller* seltenen Spezialdialoge und Fehlertexte ist weiterhin nicht nachgewiesen; daher keine pauschale Behauptung, UI-05 sei zu 100 % erfüllt.

## 3. Windows-Abnahme – bitte nur diese neuen/noch offenen Funktionen prüfen

1. Sprache **English**, eine bestehende Referenz bearbeiten. Kopfzeile im **Dark Mode** auf gute Lesbarkeit prüfen; „My reference management“, Felder und Detailpane auf deutsche Resttexte prüfen.
2. **Research Hub:** DOI-Import-Dialog und gespeicherte Recherche öffnen; insbesondere „History“ und „Last run“ prüfen.
3. **Full Text Finder:** Referenz suchen und die Ergebnisliste/Links hinsichtlich Lesbarkeit, Sprache und Verhalten prüfen. Der Volltext-Anhang war in v0.14.17 bereits bestanden und muss nicht erneut durchgeführt werden.
4. **Export Studio:** „Entire library“ → „Selected references (0)“; die Vorschau darf nicht erneut 109 Referenzen zeigen. Eine Referenz in der Bibliothek markieren und im Export Studio „Selected references (1)“ auswählen; es darf genau eine Referenz exportiert werden. Eventuell gespeichertes Exportprofil auswählen und den Profilumfang prüfen.

**Kein erneutes Testen erforderlich:** Individuelle Feldliste, DOCX/PDF aus DOTX und Full Text Finder PDF-Zuordnung (alle bereits in v0.14.17 Windows-bestanden).

## 4. MUSS-Anforderungsstatus

- **UI-05:** sichtbare gemeldete Sprachmischungen korrigiert, bislang nicht sämtliche Fehler-/Spezialdialoge vollständig nachgewiesen; Windows-Abnahme offen.
- **EXP-01 / explizite Auswahl:** Bedienlogik verbessert und automatisiert geprüft; Windows-Abnahme offen.
- **EXP-02/04/06/07/11 und FTX:** unveränderte Kernfunktionen; bereits durch v0.14.17 bzw. vorherige Tests abgedeckt, soweit dokumentiert. **EXP-07:** feste Zielordner-Speicherung ist weiterhin nicht implementiert; Browserdownload mit optionalem Dateinamen bleibt bestehen.
- **Übergreifender 0.14-Abschluss:** Der Milestone kann **noch nicht als vollständig MUSS-konform abgenommen** gelten, solange offene fachliche MUSS-Punkte (siehe v0.14.17 Anforderungsbericht) und die Windows-Abnahme nicht erledigt bzw. ausdrücklich fachlich entschieden sind.

## 5. Migration / Dateien

- Keine Änderung am SQLite-Schema.
- Bereits gespeicherte Referenzen, Gruppen, Vorlagen und Exportprofile werden nicht zurückgesetzt.
- Vor Releasewechsel lokale Bibliothek und WordTemplates-Ordner sichern.
- Zusätzlich benötigte Eingabedateien: **Nichts erforderlich**.
