# DIERS RefHub v0.16.1 – Änderungsliste

**Basis:** v0.16.0 Testrelease auf eingefrorener v0.15.9-Codebasis. Keine Migration der Bibliothek (Schema 7).

## Neu
- `refhub_csl.py`: lokale Pandoc-citeproc-Anbindung, echte CSL-Verarbeitung für komplette Dokumente; Referenztyp-, Autoren-, Datums- und Publikationsmetadaten-Mapping ohne Änderung der Quellen.
- Vier unveränderte CSL-Stile (APA 7, Vancouver, Nature, Elsevier Harvard). Eigene unabhängige In-Text-Stile mit Bibliografie aus lokalem Stilordner; keine automatischen Downloads.
- Positionsbezogene Zitationsgruppen, Mehrfachzitate, Disambiguierung, Neunummerierung, sortierte Bibliografie nur der tatsächlich zitierten Referenzen; Ausgabe enthält Klartext und strukturierte Formatierungsinformationen für den späteren Word-Client.
- API liefert lokale Stil-IDs; Render-Endpoint unterstützt Einzelreferenzen und gruppierte Referenzen. APA ist API-Standard. Legacy-Vorschauformate bleiben kompatibel.
- Word-COM-Prototyp: Stilwahl aus API, positionsbezogener Klartext, feste Verbindung zum passenden v0.16.1-Dienst, zusätzliche Vorprüfung der vorhandenen Marker vor Einfügen. Korrektur der Word-Range-Aufrufe; keine Word-Laufzeitabnahme.
- Tests auf tatsächlich ausgelieferte v0.16.1-HTML-Datei umgestellt. 11 neue CSL-Testfälle, ergänzter echter HTTP-CSL-Test.

## Abhängigkeit und Grenzen
Pandoc 3.x muss für CSL lokal installiert sein (getestet: 3.1.11.1 Linux). Kein Binary im ZIP. Vorhandene Bibliothek, Export Studio, klinische Bewertung benötigen Pandoc nicht. Noch kein installiertes Word-Add-in, keine native Rich-Text-Übernahme, keine Word-Marker für kombinierte Zitate, keine automatische Aktualisierung bei Dokumentänderungen, keine dokumentgebundene Bibliotheks-ID oder separate API-Authentifizierung. Abhängige und Fußnoten-CSL-Stile sind noch nicht unterstützt. Publikationsreife Word-Ausgabe nicht bestätigt. Kein Windows-/Word-Test durchgeführt.
