# Testbericht DIERS RefHub v0.16.5

## Basis
v0.16.4 funktional durch Nutzer geprüft: Aktualisierung bibliografischer Daten und abschließende Regression bestanden; Piktogramme nicht sichtbar; Stil-Dialog funktional, aber UX unzureichend. Die vorherige Windows-Abnahme ersetzt keine neue GUI-Prüfung.

## Tatsächlich ausgeführte automatisierte Tests
Linux-Container; Python, Node, Pandoc. Python-Module in einzelnen Prozessen, JavaScript-Skripte einzeln. Protokolle unter Testprotokolle_v0_16_5/.

| Test | Ergebnis |
|---|---|
| Python | 249/249 Tests, 56/56 Module, keine übersprungenen Tests |
| JavaScript | 68/68 Skripte |
| Neue UX-Strukturtests (Teilmenge) | 2/2 |
| Nachlauf nach finaler Bildkonvertierungs-/Installer-Änderung | 6/6 Tests (2 Module) |

Neue Tests prüfen statisch fünf eindeutige Ribbon-Controls, getImage/showImage, zwei Gruppen und Trennelement, OLE-Konvertierungsaufruf und Installer-Aufruf, Auswahl-/Öffnungsereignisse, Hintergrundverarbeitung, Generationsprüfung, Formatierungsabstände, keine Word-Schreiboperation in der Vorschau. Die bestehenden Tests prüfen u.a. die echte CSL-Ausgabe, lokale Schnittstelle, Export und klinische Bewertung. Statische Tests weisen keine tatsächliche Windows-UI-Funktion nach.

## Nicht ausgeführt / Restrisiken
Kein C#-Compiler, Windows oder Word verfügbar. Kein tatsächlicher DLL-Build, keine COM-Registrierung, keine tatsächliche Piktogramm-/Dialoganzeige und keine praktische UI-/Threading-Abnahme. Der Installer führt die neuen Bildprüfungen erst auf Windows aus. Word bestimmt die Ribbon-Breite. Vorschau-Anfragen werden sequenziell im Hintergrund verarbeitet; eine bereits laufende Anfrage wird nicht aktiv abgebrochen. Die in v0.16.4 dokumentierten funktionalen Grenzen bleiben bestehen.

## Manuelle Abnahme
Zwei UX-Prüfpunkte: Menüband und Stil-Dialog (siehe Word_Integration/README_WORD_v0_16_5.md). Keine erneute allgemeine Bibliotheks-/Clinical-Evaluation-Abnahme erforderlich. Keine zusätzlichen Dateien/Daten vom Nutzer erforderlich. Einfrieren erst nach erfolgreicher Prüfung.
