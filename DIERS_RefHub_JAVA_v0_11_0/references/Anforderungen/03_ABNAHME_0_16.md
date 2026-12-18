# Abschlussprotokoll v0.16 – 07.12.2026
Anwender hat ausdrücklich erklärt: „Gut, dann frieren wir 0.16 mit der V.6 nun ein.“ Verbindlicher Stand v0.16.6. Alle vereinbarten manuellen Prüfpunkte abgeschlossen; keine formale Gesamtproduktfreigabe.

| Release | Nutzerabnahme im Chat |
|---|---|
| 0.16.2 | 4/4: Installation, Zitationen, Stilwechsel, Aktualisierung/Persistenz bestanden. |
| 0.16.3 | Funktionen 4/4 OK; fehlende Icons, Automatikzustand/Layout und Dropdown bemängelt. |
| 0.16.4 | Automatik und Funktionen OK; Icons weiterhin fehlend, Vorschau manuell und unübersichtlich, Dialogoptik bemängelt. Metadatenupdate und Regression OK. |
| 0.16.5 | 2/2: Word-Menüband und modernisierte Zitierstilverwaltung OK. |
| 0.16.6 | 2/2: Online-Suche/Installation und lokaler Import/Stilverwaltung bestanden. |

Historischer automatisierter Abschluss laut Testbericht: 258/258 Python, 57 Module, 68/68 JS, 9 neue Stiltests als Teilmenge. Keine erneute Suite bei Übergabe. Entwicklungsumgebung konnte Windows-C# und Word nicht ausführen; Anwenderabnahme ergänzt diesen Nachweis. Live-GitHub-Abruf automatisiert wegen DNS nicht geprüft (Mocks); Nutzer hat Online-Abnahme bestanden. Alte README-/Abschlusskandidaten-Hinweise im unveränderten ZIP sind historisch, durch diese Abnahme ergänzt.

## Dokumentierte Grenzen (nicht als behoben darstellen)
- Fußnotenstile nicht unterstützt; keine Garantie aller Journalregeln oder vollständige CSL-Schemavalidierung. Suche über Dateinamen/Slug, max. 100 Treffer, keine umfassende ISSN-/Metadaten-Suche; synchrone Verwaltungsaktionen. Keine internen CSL-Editoren (B/C).
- Dokumentübergreifendes Kopieren dynamischer Zitationen nicht zuverlässig; neu einfügen. Automatische Aktualisierung aktiver Dokumente; Metadatenänderungen in RefHub erfordern manuelles Aktualisieren in Word. Ohne Dienst zuletzt gespeicherte Zitate lesbar, keine Neuberechnung. COM-Schreibfehler können partielle Änderungen hinterlassen; kein garantierter atomarer Rollback. Verzögerte synchrone API-Aufrufe können Word blockieren.
- Pandoc separat installiert, kein vollständiger Installer; Deinstallation nicht praktisch als eigener Test belegt. CitationStyles separat von SQLite sichern. Keine kryptografische Dienstauthentifizierung der bisherigen lokalen Architektur. Netzwerkbetrieb noch nicht freigegeben.
- Word-Add-in optional; spätere Installer-Anforderung siehe 05. Keine neue Word-Featureentwicklung ohne abgestimmten Bedarf; Regression und Anpassung an Teamserver erlaubt.

Vollständige historische Testberichte und Änderungslisten 0.16.0–0.16.6 liegen bei.
