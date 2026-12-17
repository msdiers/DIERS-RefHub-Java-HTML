# DIERS RefHub v0.15.8 – Testbericht und EVA-Soll-Ist-Abgleich

## Testgegenstand
Auf Basis der freigegebenen v0.15.7: aufgabenorientierte Navigation in „Klinische Bewertung“, detaillierter Projekt-CSV-Export, neue Zeitstempel im Projektbericht, keine Änderung an bibliografischen Daten oder SQLite-Schema.

## Tatsächlich ausgeführte automatisierte Tests

| Prüfung | Ergebnis |
|---|---|
| `python -m unittest discover -s tests -q` | **212/212 bestanden** |
| Alle `tests/*.js` über Node.js | **66/66 Testskripte bestanden** |
| Neue JavaScript-Detail-CSV-Prüfung | **Bestanden:** zwei individuelle Bewerterzeilen, dynamische Feldspalten, Leerausgabe, Schutz vor Tabellenformeln |
| Erweiterte Python-Projektberichtprüfung | **Bestanden:** Bewertungswerte, Projektzuordnung, `created_at`/`updated_at` aus SQLite |
| Projekt-HTTP-API und Integrationsregression | **Bestanden** (in Python-Gesamtzahl enthalten) |
| Isolierter Chromium-Bedientest der fünf Register | **Bestanden:** Registerwechsel, nur passende Aktionen sichtbar, keine JavaScript-Laufzeitfehler |
| JavaScript/Python Syntax | **Bestanden** |
| ZIP-Integrität | **Bestanden**, siehe Paketprüfung |

**Testgrenzen:** Der Chromium-Test verwendet eine isolierte, lokal eingespeiste Oberfläche. Der direkte Navigationszugriff auf lokale Dateien wird von der Testumgebung blockiert. Die echte lokale API wurde unabhängig mit HTTP-/SQLite-Tests abgedeckt. Der komplette Windows-End-to-End-Pfad bis zur geöffneten Excel-Datei ist noch durch den Anwender abzunehmen.

## EVA-MUSS-Anforderungen des Original-Lastenhefts (Abschnitt 4.7)

| Anforderung | Verlangte Abnahme | Status / Evidenz |
|---|---|---|
| EVA-01 | Benutzerdefiniertes Schema speichern, auf mehrere Publikationen anwenden | **Implementiert und zuvor unter Windows abgenommen** (v0.15.1 ff.) |
| EVA-02 | Klinische Felder, alle Einträge filtern und im Export verwenden | **Implementiert; Filter zuvor abgenommen.** Detail-CSV in v0.15.8 automatisch geprüft, Windows-Sichtprüfung offen |
| EVA-03 | Zwei voneinander unabhängige Bewertungen ohne gegenseitigen Datenverlust | **Implementiert und zuvor unter Windows abgenommen** (v0.15.0 / v0.15.6) |
| EVA-04 | Keine Evidenzklassifikation nur aus bibliografischen Metadaten; manuelle Bewertungen gekennzeichnet | **Implementiert und automatisch sowie fachlich zuvor geprüft** |

**Abschlussstatus:** EVA-01, EVA-03 und EVA-04 im abgegrenzten 0.15-Milestone technisch und durch bisherige Abnahmen gedeckt; EVA-02 erfordert noch die Sichtprüfung der erweiterten CSV. Die formale Gesamtfreigabe des Milestones ist für v0.15.9 geplant.

## Gebündelte Windows-Abnahme v0.15.8

1. **Registerstruktur:** Öffne „Klinische Bewertung“. Wechsle zwischen „Bewertungen“, „Vergleiche“, „Projekte“, „Schemata“ und „Berichte & Export“. Pro Bereich sollten nur die passenden Aktionen sichtbar sein. Bewerte nicht erneut die schon abgenommenen Alt-Funktionen.
2. **Detail-CSV:** Wähle das vorhandene Projekt mit mindestens zwei unterschiedlich ausgefüllten Bewertungen. Öffne „Projektübersicht und Bericht“ und klicke **„Bewertungsdetails als CSV“**. In Excel müssen **zwei Zeilen** für die beiden Bewerter erscheinen. Kontrolliere `evaluator`, `field_method_quality`, `field_inclusion`, `field_rationale` sowie `created_at` und `updated_at`.
3. **Bisheriger Export:** Im selben Dialog **„Projektübersicht als CSV“** ausführen. Die bisherige kompakte Darstellung muss weiterhin verfügbar sein. Prüfe, dass sie nur eine Zeile pro Vergleichsgruppe enthält.
4. **Projekttrennung:** Optional auf ein anderes Projekt wechseln und den Detail-CSV erneut erzeugen; keine Einträge aus einem fremden Projekt dürfen darin enthalten sein.

**Zusatzdateien:** Nichts erforderlich. **Vor Upgrade:** SQLite-Bibliothek bei geschlossenem RefHub sichern. Keine Wiederholung der zuvor bestandenen PDF-, Word-, Schema- oder Konsenstests nötig.

## Technische Einschränkungen
- Projektberichte spiegeln den ausgewählten Projektumfang wider; nicht sämtliche zusätzlichen Filter der Bewertungsübersicht.
- Felder verschiedener Schemata werden als gemeinsame Spaltenmenge exportiert, bei fremden Schemata bleiben nicht vorhandene Feldwerte leer.
- CSV enthält Rohwerte (z. B. `Include`/`Unclear`) aus dem Schema; die Oberflächenübersetzung verändert gespeicherte Daten nicht.
- Mit der Umsetzung sind keine Aussagen zur klinischen Evidenzqualität einzelner Studien verbunden.
