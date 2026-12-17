# DIERS RefHub JAVA / PWA v0.1.0

Dies ist der erste eigenständige Entwicklungsstand der neuen Versionslinie. Er basiert auf einer Kopie des vorhandenen v0.17.4-Testrelease und übernimmt die aktive HTML-Oberfläche v0.16.6 als Ausgangspunkt. Die Hauptoberfläche wurde nicht durch eine neue Testmaske ersetzt.

## Stand v0.1.0

Enthalten sind:

- die vertraute Bibliotheksoberfläche mit dem Original-CSS, den Dialogen, Icons und Übersetzungen;
- ein PWA-App-Shell mit installierbarem Webmanifest und Service Worker;
- private lokale Speicherung der Bibliothek und Einstellungen in IndexedDB;
- lokale Browser-API-Adapter für Bibliotheksdaten, Gruppen, Arbeitsbereiche und PDF-Anhänge;
- Revisionsprüfung gegen stilles Überschreiben durch einen zweiten Browser-Tab;
- ein Sicherungsformat und ein read-only Konverter für Kopien einer Schema-7-Bibliothek;
- eine vollständige Anforderungs- und Codepfadmatrix.

Dieser Stand ist **keine Funktionsparitäts- oder Produktfreigabe**. Recherche-Connectoren, Full Text Finder, vollständiger Export, klinische Bewertungs-API, Word-Brücke und Teamserver-Synchronisation sind noch nicht in die PWA portiert. Nicht unterstützte lokale API-Routen antworten ausdrücklich mit HTTP 501; private Bibliotheksinhalte werden nicht als Ersatz an einen Server gesendet.

## Architektur

- `index.html` wird mit `build_pwa.py` aus `original-v0.17.4/DIERS_RefHub_v0_16_6.html` erzeugt. Die beiden ursprünglichen Inline-Skripte werden als klassische Skripte ausgeliefert, damit bestehende DOM- und Bedienlogik erhalten bleibt.
- `pwa-bootstrap.js` ersetzt den lokalen SQLite-HTTP-Zugriff durch IndexedDB und einen synchronen Kompatibilitätszugriff für kleine UI-Einstellungen.
- `service-worker.js` cached ausschließlich die statische App-Shell. API-Aufrufe werden nicht gecached.
- Private Daten werden unter dem Browser-Origin gespeichert. Ein Origin-Wechsel oder das Löschen des Browserprofils erfordert eine zuvor exportierte Sicherung.
- Der PWA-Client benötigt keinen lokalen Python-Dienst im Normalbetrieb. Die Python-Dateien im Ordner `original-v0.17.4` sind die mitgelieferte Originalreferenz und nicht der Startpfad dieser PWA.

Die verwendeten Speichergrenzen, die nicht garantierte Browser-Persistenz, der fehlende Verschlüsselungsschutz des Browserprofils und die offenen Team-/Word-Funktionen sind in [ARCHITEKTUR_v0.1.0.md](./ARCHITEKTUR_v0.1.0.md) dokumentiert.

## Dateien

- [STARTANLEITUNG.md](./STARTANLEITUNG.md) – lokale Entwicklung, HTTPS-Betrieb und einmalige Migration
- [AENDERUNGSLISTE_v0.1.0.md](./AENDERUNGSLISTE_v0.1.0.md) – Änderungen und bekannte Grenzen
- [TESTBERICHT_v0.1.0.md](./TESTBERICHT_v0.1.0.md) – ausgeführte Prüfungen und tatsächliche Ergebnisse
- [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) – 71 Anforderungen mit Original- und neuen Codepfaden
- [references/](./references) – kopierte Scope-, Abnahme- und Lastenheftreferenzen
- [SHA256_MANIFEST.txt](./SHA256_MANIFEST.txt) – SHA-256 der Paketdateien, ohne Selbst- und ZIP-Prüfsumme

## Kurzstart

Für Entwicklung mit Python 3.11:

```powershell
py -3.11 -m http.server 8765 --bind 127.0.0.1
```

Danach `http://127.0.0.1:8765/` im Browser öffnen. Dieser Python-Prozess ist nur ein statischer Entwicklungsserver; er stellt kein lokales RefHub-Backend bereit. Für den Arbeitsplatzbetrieb ist eine interne HTTPS-Auslieferung der statischen Dateien erforderlich.
