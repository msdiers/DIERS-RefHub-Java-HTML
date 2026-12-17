# Testbericht DIERS RefHub v0.16.6

## Basis und Umgebung
Abgenommene v0.16.5 aus dem bereitgestellten vollständigen ZIP; Linux, Python, Node und Pandoc 3.1.11.1. Kein geeigneter Windows-.NET-C#-Compiler, kein Word verfügbar.

## Ausgeführt
| Prüfung | Ergebnis |
|---|---|
| Python-Regressionssuite (Module separat) | 258/258 Tests, 57/57 Module |
| JavaScript-Regressionssuite | 68/68 Skripte |
| Neue Tests der Stilverwaltung (in 258 enthalten) | 9/9 |
| Gezielter Nachlauf nach Ergänzung der Word-Run-Validierung | 9/9 |
| Mitgelieferter Teststil: lokaler Import mit Pandoc | Bestanden |

Die neun neuen Tests umfassen Katalogsuche/Cache mit gemocktem Netz, Pfad-/XML-Negativtests, Ablehnung nicht kompatibler Stile, Auflösung eines abhängigen Stils einschließlich Locale, Zyklus-/Eltern-URL-Schutz, lokale Installation/Deduplizierung/Ausblenden/Wiederherstellung und echte CSL-Renderausgabe nach Ausblenden, gemockten Download, lokale HTTP-Import-/Listen-/Entfernen-Operationen sowie Origin-/ungültige-Import-Abweisung und statische UI-Verträge. Protokolle in Testprotokolle_v0_16_6/.

## Nicht ausgeführt / Grenzen
- Echter Internetzugriff: Versuch auf api.github.com scheiterte an DNS-Auflösung in der Entwicklungsumgebung; Katalogantwort und Download im Test ersetzt, keine Live-Verfügbarkeit nachgewiesen. Kein Test tatsächlicher Journal-Treffer oder externen Eltern-Downloads. Import und Pandoc-Rendern wurden real durchgeführt.
- C#-Kompilierung, Word-Laden, Verwaltung und Dialog-Integration nicht praktisch geprüft. Statische UI-Tests ersetzen das nicht.
- Kein Vollständigkeitsnachweis für sämtliche CSL-Stile oder alle Journal-Vorgaben; exemplarische Struktur-/Renderprüfung. Fußnotenstile bewusst nicht unterstützt. Dateinamen-Suche begrenzt, Verwaltungsaufrufe synchron.
- Der dauerhafte Stilordner ist separat vom SQLite-Backup; bestehende Word-/COM-Restrisiken bleiben bestehen.

## Manuelle Abnahme (2 Punkte)
Online-Installation, Vorschau/Übernahme und Offline-Neustart; lokaler Import, Ausblenden ohne Dokumentverlust, erneuter Import. Anleitung: Word_Integration/README_WORD_v0_16_6.md. Keine zusätzliche allgemeine Bibliotheks-/Clinical-Evaluation-Abnahme und keine zusätzlichen Dateien vom Nutzer erforderlich.

Freigabe und Einfrieren erst nach erfolgreicher Windows-Abnahme und bewusster Akzeptanz der dokumentierten Grenzen.
