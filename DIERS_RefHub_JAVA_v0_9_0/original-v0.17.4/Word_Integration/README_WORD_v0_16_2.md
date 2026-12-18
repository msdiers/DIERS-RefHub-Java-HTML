# DIERS RefHub v0.16.2 — natives Word-COM-Add-in (Integrationskandidat)

## Status und Voraussetzungen
C#-Quellcode mit RibbonX, lokalen WinForms-Dialogen und Word-COM-Zugriff. Kein Office.js, keine externe Webanwendung und keine Makroaktivierung. Die DLL wird auf Windows durch den vorhandenen .NET-Framework-4.x-C#-Compiler erstellt. Hier konnte weder Windows-C# kompiliert noch Word geöffnet werden. Installation und tatsächliches Laden sind Bestandteil der notwendigen Abnahme. Kein produktives Manuskript verwenden.

- Windows-Desktop-Word (Microsoft 365/Word 2016 oder neuer als Ziel, nicht bereits verifiziert), .NET Framework 4.x mit csc.exe und Windows PowerShell 5.1.
- RefHub 0.16.2 mit Python 3; vorhandene v0.16.1 schließen.
- Pandoc 3.x separat installieren: https://pandoc.org/installing.html (Windows). `pandoc --version` in einer **neuen** Eingabeaufforderung prüfen. Falls nicht im PATH, `REFHUB_PANDOC` vor RefHub-Start auf die vollständige EXE setzen. Getestete Linux-Version: 3.1.11.1. Kein Pandoc-Binary im ZIP.

## Einmalige Installation
1. Word vollständig schließen (auch eventuell im Hintergrund laufende Word-Prozesse).
2. `Word_Addin_installieren.bat` starten. Das Skript kompiliert die DLL in `%LOCALAPPDATA%\DIERS\RefHub\WordAddin`, prüft per Reflection die Instanziierung und Ribbon-XML und registriert dann ausschließlich eigene COM-/Word-Einträge unter HKCU (32-/64-Bit-Registryansicht). Es ändert keine Office-Sicherheits-/Makroeinstellungen und benötigt konzeptionell keine Administratorrechte. Unternehmensrichtlinien können die Ausführung/Registrierung verhindern. Das Skript ist nicht digital signiert; es nutzt ExecutionPolicy Bypass nur für den gestarteten PowerShell-Prozess, keine globale Änderung.
3. RefHub starten, Word öffnen, neue Datei als .docx speichern. Menüband `DIERS RefHub` suchen. Falls nicht sichtbar: Datei > Optionen > Add-Ins > Verwalten: COM-Add-Ins > Gehe zu; Status von DIERS RefHub prüfen. Bei Fehler bitte Installationsausgabe und Word-Status sichern, nicht Sicherheitsrichtlinien umgehen.
4. Entfernen: Word schließen, `Word_Addin_entfernen.bat` ausführen. Nur die eigenen Registry-Einträge und versionierten DLLs werden entfernt. RefHub-Datenbank und DOCX bleiben erhalten; Zitationsfelder werden nicht gelöscht.

## Bedienung
- **Zitat einfügen:** Cursor in Haupttext setzen (keine Textauswahl, außerhalb bestehender Inhaltssteuerelemente). Suche nach Autor, Titel, Jahr oder DOI. Max. 100 Ergebnisse je Suche. Quellen per Strg/Umschalt markieren, `Auswahl übernehmen` in die rechte Liste. Weitere Suchen möglich; die rechte Liste bleibt erhalten. `Einfügen` setzt eine Zitationsgruppe. Die Bibliografie wird im selben Schritt aus allen aktuellen RefHub-Zitationen aufgebaut/aktualisiert. Eine separate Überschrift kann außerhalb des verwalteten Bibliografiefelds hinzugefügt werden.
- **Aktualisieren:** Zitationsfelder in Dokumentreihenfolge auslesen, alle Zitate und die Bibliografie neu berechnen. Nach Löschen/Verschieben eines ganzen Zitationsfelds manuell anklicken. Bibliografiefeld bei null Zitationen entfernen. Keine Aktualisierung bei bloßen Texteingaben in dieser Version.
- **Zitierstil:** APA 7, Vancouver, Nature, Elsevier Harvard und lokale eigenständige In-Text-CSL-Dateien aus `styles/`; Auswahl gilt für das Dokument. Stilwechsel rendert Zitate und Bibliografie gemeinsam. Der Dialog ist derzeit deutsch. Die Ausgabe basiert auf CSL, nicht Word-eigenen Zitierstilen.

## Marker, Daten und Grenzen
Einzelzitate mit ID <=59 Zeichen: `RH:C:<id>`. Andere Zitationsgruppen: `RH:G:<uuid>` und Word-Dokumentvariable `RHCluster_<uuid>` (kommagetrennte IDs). Bibliografie: `RH:BIB`; Stil: `RefHubCitationStyle`. Speicherung in DOCX. Die Gruppe überlebt konzeptionell Speichern/Öffnen; beim Kopieren einer Gruppe in ein anderes Dokument fehlt ggf. die Variable, dann Abbruch vor Änderungen. Keine dokumentübergreifende Bibliotheksbindung, keine Snapshot-Daten für Offline-Nutzung, keine automatische Ereignisaktualisierung und keine Bearbeitung bestehender Zitationsgruppen per Dialog; v0.16.3 geplant. Word-Formatierung wird aus den Pandoc-AST-Runs auf Word-Font-Eigenschaften übertragen; Linktext ist Klartext, nicht automatisch ein aktiver Hyperlink. Hängender Einzug, Zeilenabstand und Eintragsabstand werden auf Word-Absätze abgebildet; journalspezifische Speziallayouts sind nicht vollständig geprüft. Kopf-/Fußzeilen, Fußnoten, verschachtelte/überlappende Felder, Änderungsverfolgung und geschützte Dokumente sind nicht unterstützt bzw. werden abgewiesen. Änderungen werden in einer Undo-Gruppe zusammengefasst, aber Word-COM-Fehler können Teiländerungen hinterlassen: in diesem Fall Strg+Z, nicht speichern. Transaktionale Absicherung bleibt offen.

Kommunikation nur mit 127.0.0.1:8850–8854 und passender Health-Version; kein Proxy, keine Redirects. Read-only-API und Host-/Origin-Validierung; noch keine per-user Authentifizierung oder kryptografische Dienstidentität. Keine Datenbankmigration. Alte PowerShell-Prototyp-Befehle sind deaktiviert, um neue Gruppenmarker nicht zu beschädigen. Statische RefHub-Exporte und Clinical Evaluation bleiben separat.

Technische Referenz: Microsoft Learn, https://learn.microsoft.com/en-us/office/vba/library-reference/concepts/customize-the-office-fluent-ribbon-by-using-a-managed-com-add-in ; https://learn.microsoft.com/en-us/office/client-developer/word/content-controls-in-word . CSL-/Pandoc-Lizenzen siehe README_WORD_v0_16_1.md.

## Gebündelte Windows-/Word-Abnahme (noch offen)
Ausschließlich eine neue, entbehrliche DOCX verwenden. Keine Abnahme der alten Funktionen erneut nötig.

1. **Installation:** Pandoc prüfen, Word-Add-in installieren, Word öffnen. Registerkarte DIERS RefHub mit drei Buttons sichtbar? Meldung des Installationsskripts und Word-Version/Bitness nur bei Fehler angeben.
2. **Einfügen:** APA 7 voreingestellt. Quelle A als Einzelzitat, danach Quelle B an anderer Position, danach A und B als gemeinsame Zitation (gern aus zwei Suchen). Ergebnis: drei Felder, Bibliografie enthält A/B jeweils nur einmal. APA-Formatierung: Zeitschrift/Band kursiv, ggf. hängender Einzug. Keine anderen Texte überschrieben.
3. **Stilwechsel:** Vancouver und Nature auswählen; Zitationsnummern konsistent mit Auftretensreihenfolge, Nature hochgestellt; anschließend APA 7 zurückwechseln. Keine zusätzlichen Bibliografiefelder.
4. **Manuelle Aktualisierung:** Ein komplettes A-Zitationsfeld und anschließend alle weiteren A-Vorkommen entfernen, dann Aktualisieren. Nur B bleibt, nummerische Ausgabe bei entsprechendem Stil beginnt wieder mit 1. Datei speichern, Word schließen/öffnen, Aktualisieren erneut möglich. Bei Fehler Bildschirmfoto oder genaue Meldung, keine private Referenzliste nötig.

Rückmeldung genügt: 1–4 bestanden/nicht bestanden, bei Abweichung kurze Beschreibung. Bei Punkt 1 fehlgeschlagen: weitere Tests nicht durchführen. Automatische Aktualisierung, Editieren bestehender Gruppen, sichere Persistenz-/Konfliktlogik und Installer-Konsolidierung werden in den folgenden Releases behandelt.
