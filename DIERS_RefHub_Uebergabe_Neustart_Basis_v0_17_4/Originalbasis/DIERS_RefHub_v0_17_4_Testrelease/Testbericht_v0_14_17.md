# DIERS RefHub v0.14.17 – Testbericht und MUSS-Abgleich

**Datum:** 01.12.2026  
**Basis:** v0.14.16  
**Status:** Großer Entwicklungsschritt / Abnahme noch offen – **nicht als vollständig abgenommener Milestone ausgeben**.

## 1. Geänderte Features

| Bereich | Änderung | Zuordnung |
|---|---|---|
| Listenformate | Neuer Editor für frei kombinierbare Standard- und individuelle Referenzfelder, Feldreihenfolge, Trennzeichen, Satztrenner, Leerfeldbehandlung, Autorenoption, Nummerierung und Sortierung | EXP-02 (erweitert) |
| Exportprofile | Regeln, Feldliste, Sortierung, Vorlagen-ID, Dateiformat und optionaler Exportdateiname lokal in SQLite; Kompatibilität älterer Profile | EXP-07 (erweitert) |
| DOTX | Zusätzliche DOTX-Vorlagen importieren, auswählen und DOCX daraus erzeugen; Vorlagen bleiben unverändert | EXP-04, EXP-06, EXP-11 (erweitert) |
| Zwischenablage | Zusätzlich zu Text kann formatierter HTML-Inhalt kopiert werden, soweit die Browser-API dies zulässt | EXP-08 (erweitert) |
| Sprachen | Ergänzte EN-Bezeichnungen für neue Bedienelemente | UI-05 (teilweise) |
| Dokumentausgabe | Eigene Dateinamen für Downloadprofile | EXP-07 (teilweise) |

**Wichtig:** Individuelle Felder werden nicht automatisch in APA-Publikationslisten ausgegeben. Ihre bewusste Auswahl ist ausschließlich im frei konfigurierbaren Feldlistenmodus möglich – gemäß dokumentierter Fachentscheidung zu REF-04.

## 2. Tatsächlich ausgeführte automatisierte Tests

- **180/180 Python-Tests erfolgreich** (zusätzlich vier Subtests).
- **55/55 JavaScript-Testskripte erfolgreich**.
- Unter den neuen Tests: gültige und ungültige Formatregeln (inkl. Feldreihenfolge und ungültiger Ziel-Dateiname), SQLite-Rückwärtskompatibilität, Datenbestand bleibt bei abgewiesenen Profilen erhalten, eigener DOTX-Import, Reject von HTML/falschem ZIP, DOCX-Erzeugung mit Platzhalter, unveränderte Hashsumme der Quelldatei.
- Lokaler HTTP-Integrationstest: `/api/health`, Vorlagenliste, ungültige Vorlage (HTTP 400), gültiger DOTX-Upload (HTTP 201), Word-Ausgabe mit eigener Vorlage (HTTP 200); Inhalt der erzeugten DOCX geprüft.
- Isolierter Chromium-E2E-Test: Export Studio öffnen, Feldlisten-Editor ändern, Live-Vorschau, Profil speichern, benannte TXT-Datei herunterladen und Sprachwechsel. **Bestanden.**
- Python-Kompilierung, JavaScript-Syntaxprüfung sowie ZIP-Integritätsprüfung.

**Testgrenzen:** Chromium wurde wegen Einschränkungen der Testumgebung als isolierte lokale Oberfläche geladen; dies ersetzt keinen realen Windows-/Word-E2E-Test. Eine systemweite automatische Übersetzungsabnahme aller seltenen Dialoge wurde nicht erbracht. Die PDF-Ausgabe mit eigener DOTX wurde nicht auf echtem Windows/Word nachgeprüft.

## 3. Lokaler MUSS-Abgleich gegen Lastenheft v1.0

Legende: **bestätigt** = vorheriger Abnahmestand bzw. vorliegender automatisierter Nachweis; **teilweise** = wesentliche Funktion vorhanden, Abnahmekriterium nicht voll belegt; **offen** = nicht als erfüllt anzusehen. Die Kriterien für Teamserver (COL-02 ff.), klinische Bewertung (EVA) und das geplante dynamische Word-Add-in sind nicht Bestandteil des Bibliotheks-Meilensteins 0.14, bleiben aber ausdrücklich Anforderungen an spätere Meilensteine.

| Anforderung | Stand | Begründung / Prüfgrenze |
|---|---|---|
| REF-01, REF-02 | bestätigt im bisherigen Release-Stand | 12 Referenztypen, Metadaten-/CSL-Roundtrips und Autorenstruktur geprüft |
| REF-03 | teilweise | Private Notizen, Tags, Lesestatus vorhanden; Team-Anmerkungen erst mit Teamserver |
| REF-04 | bestätigt mit Fachänderung | Typisierte zentrale eigene Felder, Filter, strukturierter Austausch; absichtlicher Ausschluss aus Publikationslisten |
| REF-05 | bestätigt | Kontrollierte Dubletten-Zusammenführung bereits unter Windows abgenommen |
| GRP-01 bis GRP-04 | bestätigt im bisherigen Release-Stand | Group Sets, Smart/Combination Groups, Mehrfachzuordnung und Entfernen geprüft |
| GRP-05 | teilweise / spätere Teamphase | Lokale Gruppen privat; echte Mehrbenutzer-Freigabe noch nicht testbar |
| IMP-01, IMP-02 | bestätigt im bisherigen Release-Stand | DOI-Vorschau und konservative Metadaten-Anreicherung |
| IMP-04 | teilweise | RIS/BibTeX/CSL-JSON/NBIB belegt; alle Varianten Mehrfach-PDF-Import nicht neu abgenommen |
| RES-01 bis RES-05, RES-07 | teilweise bis bestätigt im bisherigen Stand | PubMed, Europe PMC, OpenAlex, Browserquellen und Importpfad implementiert; reale API-Fehlerbedingungen nur eingeschränkt nachgestellt |
| RES-06 | bestätigt im bisherigen Release-Stand | Rechercheprotokolle mit Ausführungshistorie in SQLite, erneuter Lauf und JSON-Ausgabe |
| FTX-01 bis FTX-05, FTX-07 | teilweise | Finder / Batch / Quellenstatus implementiert; vollständige reale Prüfserie mit 50 unterschiedlichen Quellen und institutionellem Zugriff noch offen |
| EXP-01, EXP-03 | bestätigt im bisherigen Stand | Auswahl und TXT/CSV/TSV/RIS/BibTeX/DOCX und ergänzende Formate; vollständiger Windows-E2E-Export noch offen |
| EXP-02 | teilweise | Editor neu erweitert; beliebige Bewertungsfelder erst im klinischen Milestone, komplexe konditionale Feldregeln noch begrenzt |
| EXP-04, EXP-05, EXP-06, EXP-11 | teilweise | Standard- und zusätzliche DOTX; Vorlage unverändert; Word-Layout mit eigenem Musterdokument erfordert Windows-Golden-Test |
| EXP-07 | teilweise | Profile inkl. Regeln, Format, Vorlage, Name und dynamischen Gruppen; expliziter dauerhaft gespeicherter Zielordner/Zielpfad fehlt |
| EXP-08 | teilweise | Text-/HTML-Clipboard und Vorschau; Rich-Clipboard-Betrieb abhängig vom Windows-Browser |
| UI-01, UI-02, UI-04 | weitgehend implementiert | Drei-Panels, Navigation, Suchen, Filter, Ansicht, Dark Mode; vollständige Tastatur-/Neu-start-Abnahme nicht nachgewiesen |
| UI-05 | teilweise | Core-DE/EN implementiert; einzelne alte Spezialdialoge/Fehlertexte nicht vollständig nachgewiesen |
| COL-01, Q-07 | offen als Gesamtprodukt | Aktueller lokaler Python-Batch-Start ist noch kein sauber getesteter Windows-Installer |
| Q-01, Q-05, Q-06, Q-08 | teilweise / laufende Prüfung | Vorhandene Integritäts-/Austauschtests; vollständige Störtests und Quellen-/Rechtematrix ausstehend |

**Gesamtfeststellung:** Der Abschluss sämtlicher MUSS-Anforderungen ist **noch nicht nachgewiesen**. Insbesondere EXP-07 (Zielpfad), UI-05 (Vollübersetzung) sowie vereinzelte Import-/FTX-/Word-E2E-Abnahmen sind keine Formalien. Es wäre nicht vertretbar, 0.14 allein aufgrund der grünen Regression endgültig als vollständig abgeschlossen zu bezeichnen.

## 4. Benötigte Windows-Abnahme (gezielt, kein Wiederholen bisher bestandener Tests)

1. **Feldlistenformat:** Export Studio → „Einfache Feldliste“ → „Listenformat bearbeiten“. Felder `title`, `year` und ein eigenes Feld `custom:<Feldname>` angeben; Sortierung/Trenner prüfen; TXT exportieren; Profil speichern, RefHub neu starten und „Profil ausführen“. Inhalt und Dateiname prüfen.
2. **Eigene DOTX:** Ein eigenes DOTX-Dokument mit Text, Kopf-/Fußzeile und einem Absatz `REFHUB_REFERENCES` anlegen oder bereitstellen. Im Export Studio importieren, auswählen und DOCX erzeugen. Prüfen: Bibliografie exakt an der Marke, übriger Inhalt und Formatierung unverändert; ursprüngliche DOTX-Datei unverändert. PDF anhand derselben Vorlage einmal testen.
3. **Englische Oberfläche:** Nur zuvor auffällige oder noch nicht geprüfte Dialoge durchsehen, besonders Export Studio, Metadaten-Ergänzung und Importdialoge. Unübersetzte Begriffe bitte mit einem Screenshot dokumentieren.
4. **Institutioneller Full Text Finder:** Falls verfügbar einen zugriffsberechtigten Publisherlink im Browser öffnen und eine manuell heruntergeladene PDF korrekt zuordnen; unberechtigte Inhalte nicht automatisiert abrufen.

## 5. Dateien, Datenhaltung und Migration

- **Benötigte Zusatzdateien:** Für Funktionstest 1 keine. Für Test 2 ist **eine eigene DOTX-Testvorlage erforderlich** (die integrierte Standardvorlage bleibt enthalten).
- Vor dem Wechsel **SQLite-Bibliothek sichern**; Daten liegen unter `%LOCALAPPDATA%\DIERS RefHub` (Windows). Neu: eigene DOTX unter `%LOCALAPPDATA%\DIERS RefHub\WordTemplates`; für vollständige Sicherung ebenfalls kopieren.
- Das Datenbankschema wird nicht ersetzt. Bestehende Exportprofile bleiben lesbar. Ein fehlender eigener Vorlagen-Hash wird beim Export gemeldet und nicht stillschweigend durch Standardvorlagen ersetzt.
- Bekannte Grenze: Browserdownload erlaubt keine garantierte erneute Ablage in einem vorher gewählten Ordner; der Dateiname wird aus dem Profil übernommen.

## 6. Offene Abnahmeentscheidung

Nach den Windows-Tests und der fachlichen Klärung der konkret offenen MUSS-Punkte kann der Bibliotheks-Milestone formal abgenommen werden. Eine stillschweigende Verschiebung von MUSS-Anforderungen wurde **nicht** vorgenommen.
