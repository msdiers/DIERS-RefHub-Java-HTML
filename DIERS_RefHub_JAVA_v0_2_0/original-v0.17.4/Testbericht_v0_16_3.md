# Testbericht DIERS RefHub v0.16.3

## Ausgangslage
v0.16.2: vier von vier Windows-/Word-Prüfpunkten durch Nutzer am 07.12.2026 bestätigt. Nicht als Testergebnis der neuen Version gewertet.

## Tatsächlich ausgeführte automatisierte Tests
Linux-Container, Python 3, Node, vorhandener Pandoc. Python-Module separat gestartet (isolierte Prozesse), JavaScript-Skripte einzeln. Protokolle unter Testprotokolle_v0_16_3/.

| Test | Ergebnis |
|---|---|
| Python | 243/243, 54/54 Module, keine übersprungenen Tests |
| JavaScript | 68/68 Skripte |
| Neue Tests (Teilmenge Python) | 4/4 |
| Python Syntaxprüfung refhub_local.py | bestanden |

Neue Tests: UUID-Persistenz, unabhängige Datenbanken und Schema 7; echte lokale HTTP-Anfragen für ID-Vorbefüllung, gebundenes Rendering und falsche UUID/fehlende bzw. ungültige IDs; CSL-Render für Kopieren/Bearbeiten/Entfernen aller Quellen; statische Prüfung der Client-Schutzmechanismen. Bestehende Tests prüfen auch vier CSL-Stile und Formatierungsinformationen. JavaScript-Tests verwenden aktive HTML v0.16.3.

## Nicht ausgeführt / Grenzen
Kein geeigneter C#-Compiler/Windows/Word verfügbar. C#-Build, Registrierung, Timerverhalten, GUI, Cursor- und Undo-Verhalten sind nicht praktisch getestet. Statische Quellcodeprüfungen ersetzen keinen C#-Build. Synchronous Word-UI-Anfragen, fehlende Offline-Snapshots, fehlende automatische Metadaten-/Speicherereignisüberwachung, dokumentübergreifende Kopiergrenzen und fehlende transaktionale COM-Rollback-Garantie siehe Anleitung. Keine produktive Freigabe.

## Manuelle Abnahme
Vier gebündelte Prüfpunkte in Word_Integration/README_WORD_v0_16_3.md (Upgrade, Bearbeiten, Automatik, Persistenz/Fehler). Kein erneuter Test der gesamten Bibliothek. Keine zusätzlichen Dateien/Daten erforderlich.
