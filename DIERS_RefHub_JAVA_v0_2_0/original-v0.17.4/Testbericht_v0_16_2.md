# DIERS RefHub v0.16.2 – Testbericht

**Datum:** 07.12.2026 · **Status:** Integrationskandidat; Windows-/Word-Abnahme offen.

## Tatsächlich ausgeführte automatisierte Tests

| Prüfung | Ergebnis | Umfang |
|---|---|---|
| Python, vollständiger Satz von 53 Modulen | **239/239 Tests bestanden; 0 übersprungen** | Separate Prozesse pro Modul, parallel, Zeitlimit. Alle Module erfolgreich, keine Timeouts. |
| Neue Formatierungs-/Add-in-Strukturtests (Teilmenge) | **8/8 bestanden** | Verschachtelte Formatierungen/Unicode, nicht unterstützte AST-Elemente, Anführungszeichen/Linktext, leere Ausgabe, vier echte CSL-Stile, Format-Runs, APA-Einzug/Zeilenabstand, Nature-Hochstellung, Neunummerierung/keine Datenmutation, Ribbon-XML/Callback-Zuordnung und Installer-Struktur. |
| Word-Kern/HTTP (Teilmenge) | **8/8 bestanden** | Echte lokale HTTP-Requests mit SQLite-Testbibliothek, Suche, CSL-Gruppen, Format-Runs/Layout, fehlende IDs, ungültige Requests, fremde Host-/Origin-Header. |
| JavaScript | **68/68 Skripte bestanden** | Bestehende UI-/Regressionsskripte gegen aktuelle HTML-Datei. Kein realer Browser- oder Word-GUI-Test. |
| Gezielte Wiederholung nach abschließender Add-in-Dialog-/Legacy-Änderung | **8/8 Python-Tests + 1/1 JS-Skript bestanden** | Formatierung/Add-in-Struktur und Word-Bridge-UI-Struktur; nicht erneut alle 239/68. |
| Python-Kompilierung | **bestanden** | refhub_local.py, refhub_word_live.py, refhub_word_format.py, refhub_csl.py. |
| ZIP-Integrität | **bestanden** | ZIP-Datei mit vollständigem Release; Testarchiv gelesen und CRC geprüft. |

Protokolle des vollständigen Durchlaufs: `Testprotokolle_v0_16_2/Python.txt` und `JavaScript.txt`. Pandoc 3.1.11.1 unter Linux. Synthetische Bibliotheksdaten; keine private Nutzerbibliothek geöffnet. Keine externe Dienstverfügbarkeit als Live-Test behauptet. Keine Datenbankmigration.

## Nicht ausgeführt / Restrisiken

- Kein Windows, Word, Windows PowerShell, .NET Framework C#-Compiler oder .NET/Mono in dieser Umgebung. **C#-Quellcode nicht kompiliert, DLL nicht gebaut, Registry- und COM-Ladeverhalten nicht getestet.** Statische XML-/Quellcodeprüfungen sind kein Compiler- oder GUI-Test. Der Windows-Installer enthält einen Build- und Reflection-/Ribbon-Smoke-Test, der erst auf Windows ausgeführt wird.
- Word-Formatierung, Einfügen und Erhalt von Inhaltssteuerelementen, Absatzformatierung und Undo-Gruppierung sind implementiert, aber nicht praktisch verifiziert. Bei COM-Fehlern können Teiländerungen entstehen; nur ein entbehrliches Testdokument verwenden. Keine Freigabe für produktive Manuskripte.
- CSL-Engine und Formatierungsdaten werden getestet, nicht sämtliche journalspezifischen Layouts. Hyperlinktext wird als normaler Text geschrieben. Eigene CSL-Stile müssen selbstständig, In-Text-Stile mit Bibliografie sein. Abhängige und Fußnotenstile nicht unterstützt.
- Automatische Aktualisierung bei allgemeinen Dokumentänderungen, Editieren bestehender Zitate, sichere Bibliotheks-/Dokumentbindung und Offline-Kopierkonflikte fehlen. Gruppenmarker mit Dokumentvariablen sind bei Kopieren zwischen Dokumenten ggf. nicht auflösbar und führen dann zum Abbruch. Keine per-user API-Authentifizierung; Host-/Origin-Prüfung und Loopback sind nicht mit Authentifizierung gleichzusetzen.
- Pandoc ist nicht gebündelt. Unternehmensrichtlinien können unsignierte COM-Add-ins oder die Skriptausführung blockieren; keine Sicherheitsrichtlinien umgehen.

## Manuelle Windows-/Word-Abnahme (notwendig)

1. Pandoc prüfen/installieren, Word schließen, `Word_Integration/Word_Addin_installieren.bat` starten. Word neu öffnen; Registerkarte DIERS RefHub sichtbar. Bei Fehler hier stoppen und Ausgabe senden.
2. Neues DOCX: Einzelzitate A/B und gemeinsames A+B-Zitat aus zwei Suchen einfügen; Bibliografie nur A/B, APA-Kursivschrift/Einzug, keine Fremdtextänderung.
3. Wechsel Vancouver, Nature (hochgestellte Nummern), zurück zu APA 7; alle Zitate und eine Bibliografie konsistent.
4. A-Zitationen vollständig entfernen, Aktualisieren; nur B verbleibt. DOCX speichern/schließen/öffnen, erneut aktualisieren. Nur neue Word-Funktionen prüfen, keine erneute manuelle Abnahme der alten Bibliotheks-/Clinical-Funktionen erforderlich.

**Benötigte Dateien/Daten vom Anwender:** Nichts zusätzlich. Bei Fehler: genaue Meldung, ggf. Screenshot/Installationsausgabe; keine privaten Publikationsdaten. Details und Deinstallation: `Word_Integration/README_WORD_v0_16_2.md`.
