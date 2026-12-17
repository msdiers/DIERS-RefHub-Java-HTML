# Testbericht DIERS RefHub v0.16.4

## Basis und Vorabnahme
v0.16.3: alle vier funktionalen Windows-Prüfpunkte durch Nutzer am 07.12.2026 bestätigt. Die UI-Wünsche sind in v0.16.4 aufgenommen. Vorherige Abnahmen sind keine ausgeführten GUI-Tests der neuen Version.

## Tatsächlich ausgeführte automatisierte Tests
Linux-Container; Python 3, Node, Pandoc 3.1.11.1. Python-Testmodule in isolierten Prozessen, JS-Skripte einzeln, aktive HTML v0.16.4. Protokolle im ZIP unter Testprotokolle_v0_16_4/.

| Test | Ergebnis |
|---|---|
| Python | 247/247, 55/55 Module, keine übersprungenen Tests |
| JavaScript | 68/68 Skripte |
| Vier neue Tests (Teilmenge Python) | 4/4 |
| Zusätzlicher Nachlauf der vier neuen Tests nach abschließender Ribbon-Invalidierungsänderung | 4/4 |

Neue Tests: Ribbon-XML mit fünf gleich großen Controls und jeweils eindeutigen Icon-Bezeichnern, Toggle-Callback-Quellcode/Invalidierung; statische Prüfung der Vorschau als Render-Aufruf ohne Dokument-Schreiboperation; statische Installer-Gates vor Registrierung; tatsächliche CSL-Ausgabe nach Änderung der Metadaten und Entfernung/Wiedereinfügen. Bestehende Tests prüfen auch HTTP, Bibliotheksbindung/Fehlerfälle, Export, Clinical Evaluation und die vier CSL-Stile.

## Nicht ausgeführt / Restrisiken
Kein C#-Compiler, Windows oder Word verfügbar. Kein tatsächlicher Build, kein Ribbon-/GUI-/Icon-/Toggle-Ladetest, keine Registry-/Deinstallationsprüfung, kein praktischer Vorschau-Formatierungstest in Word. Statische Tests können keine COM-Laufzeitfehler erkennen. Dokumentübergreifende Kopie, fehlende Offline-Snapshots, synchrone Word-UI-Aufrufe, fehlende Metadaten-/Save-Event-Überwachung und fehlende atomare COM-Rollback-Garantie bleiben Restrisiken. Pandoc separat erforderlich; kein Komplett-Installer. Siehe Anleitung/Abschlussabgleich. Keine produktive Freigabe vor Abnahme.

## Manuelle Abnahme
Vier gebündelte Punkte in Word_Integration/README_WORD_v0_16_4.md. Keine zusätzlichen Dateien/Daten erforderlich. Einfrieren erst nach Bestätigung und Akzeptanz der offenen Grenzen.
