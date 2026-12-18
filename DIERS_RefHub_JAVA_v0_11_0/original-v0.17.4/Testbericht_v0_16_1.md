# DIERS RefHub v0.16.1 – Testbericht

**Datum:** 07.12.2026 · **Status:** Entwicklungsrelease, keine Windows-/Word-Abnahme.

## Tatsächlich ausgeführte Tests

| Prüfung | Ergebnis | Umfang |
|---|---|---|
| Python: vollständiger Satz von 52 Testmodulen | **231/231 Tests bestanden, 0 übersprungen** | Jedes Modul separat mit unittest discover ausgeführt; alle Module erfolgreich. Kein einzelner gemeinsamer Prozesslauf behauptet. |
| Neue CSL-Tests (Teilmenge obiger 231) | **11/11 bestanden** | Vier echte Stile, kombinierte Zitationen, APA-Disambiguierung, Reihenfolge und Löschen, nur zitierte Quellen, Kapitel-/Artikelmetadaten, strukturierte Namen, Datum, Kursiv-/Hochstellungs-AST, lokale eigene Stildatei und deutsche Lokalisierung, ungültige Stile und IDs, fehlende Referenzen, fehlender Prozessor, keine Mutation der Eingabedaten. |
| Word-Kern/HTTP (Teilmenge obiger 231) | **8/8 bestanden** | Einschließlich realer lokaler HTTP-Anfragen mit SQLite-Testbibliothek und CSL, Origin-Blockade, fehlerhafter Eingaben und Legacy-Vorschauformaten. |
| JavaScript | **68/68 Skripte bestanden** | Alle vorhandenen JS-Testskripte gegen aktuelle HTML-Datei; einschließlich struktureller Prüfung der Word-Brücke. Kein Browser-/Word-GUI-Test. |
| Python-Kompilierung | **bestanden** | refhub_local.py, refhub_word_live.py, refhub_csl.py. |
| ZIP-Integrität | **bestanden** | Vollständiges Release mit Quellcode, CSL-Dateien, Tests, Dokumentation; ohne Python-Caches und Diagnose-Logs. |

Die Python-Module wurden isoliert, parallel und mit Zeitlimit je Modul ausgeführt; keine fehlgeschlagenen oder zeitüberschrittenen Module im finalen Lauf. Externe Dienste wurden nicht als Live-Produktionstest verifiziert. Die Tests verwenden synthetische Daten, nicht die private Nutzerbibliothek. Getesteter CSL-Prozessor: Pandoc 3.1.11.1, Linux. Testprotokolle liegen unter `Testprotokolle_v0_16_1/`.

## Offene Prüfungen / Restrisiken
- Word, Windows COM und PowerShell 5.1 stehen hier nicht zur Verfügung. Die COM-Änderungen sind nicht praktisch in Word geprüft. Das Add-in fehlt weiterhin; keine fachliche Abnahme der Word-Formatierung.
- Die Engine liefert Rich-Text-Struktur; der aktuelle COM-Prototyp übernimmt Klartext. Keine verifizierte Kursivschrift/Hochstellung oder automatische Word-Ereignisse. Kombinierte Zitationen funktionieren nur engine-/API-seitig. Keine transaktionale Absicherung aller COM-Dokumentänderungen.
- Pandoc ist eine zusätzliche lokale Abhängigkeit und noch nicht in einen Windows-Installer eingebunden. Andere Versionen sind nicht getestet. Vier lokale Stile sind getestet; nicht alle verfügbaren CSL-Stile oder alle Referenztyp-/Stilkombinationen.
- Keine zusätzliche lokale Word-Authentifizierung, keine Bibliotheksbindung für geteilte Dokumente. Nur lokaler Dienst und bereits vorhandene Origin-Prüfung. Bei fehlender Quelle wird die Render-Anfrage abgebrochen, keine automatisierte Löschung.
- Die bisherige Datenbankstruktur (Schema 7) wurde nicht geändert. Die private Nutzerbibliothek wurde nicht geöffnet oder verändert.

## Manuelle Abnahme / benötigte Dateien
**Nicht erforderlich** für v0.16.1. Die gebündelte Windows-/Word-Abnahme ist für das nächste Add-in-Release vorgesehen. Keine zusätzliche Nutzerdatei nötig. Für eine spätere Word-Ausführung muss Pandoc lokal verfügbar sein; Anleitung liegt bei.
