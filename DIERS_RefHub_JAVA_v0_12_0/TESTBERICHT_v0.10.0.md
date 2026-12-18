# Testbericht – DIERS RefHub PWA v0.10.0

## Ergebnis

Der lokale DOCX-Export, die Standardvorlage und der Import eigener DOTX-Vorlagen wurden in Servertests geprüft. Der PDF-Endpunkt wurde mit einem isolierten Konverterstub getestet; eine echte Microsoft Word-/LibreOffice-Konvertierung wurde nicht abgenommen. v0.10.0 ist ein Pilot-/Entwicklungsstand.

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `py -3.11 build_pwa.py` | Erfolgreich; erzeugte PWA zeigt v0.10.0 |
| `py -3.11 -m unittest discover -s tests -p 'test_*.py' -v` | 10 Tests bestanden; Teamserver, Migration/Export und Word-Routen |
| `py -3.11 -m py_compile team_server.py build_pwa.py tools\generate_parity_matrix.py tools\package_release.py tests\test_team_server.py tests\test_migration_export.py` | Erfolgreich |
| `GET /v1/health` | HTTP 200; API-Version 0.10.0 und Exportfunktionen ausgewiesen |
| Browser-API-Adapter | Direkter Browseraufruf der same-origin Template-Liste und DOCX-Route erreicht den lokalen Server; DOCX-Response enthält ZIP-Magic und korrekten MIME-Typ |
| Standard-DOCX | ZIP/OXML lesbar; Vorschautext und Kursivmarkierung enthalten; Standard-DOTX-Prüfsumme unverändert |
| Eigene DOTX | Gültige Vorlage wird gehasht, gespeichert und gelistet; Einfügemarke wird ersetzt, restlicher Dokumenttext bleibt erhalten |
| Eingabeprüfung | Ungültiges DOTX wird abgelehnt; fremder Origin erhält HTTP 403 |
| PDF-Route | MIME-/Downloadpfad mit Konverterstub geprüft; kein Test einer installierten Office-Konvertierung |

Die Tests validieren API-Verhalten und erzeugte OOXML-Struktur, nicht das Rendering in jeder Microsoft-Word-Version.

## Nicht abgenommen

- Reale PDF-Konvertierung auf den unterstützten Windows-/Office-Installationen sowie LibreOffice-Versionen.
- Word-/DOTX-Rendering, Kundenvorlagen und Einfüge-/Formatierungsabnahme.
- Windows-Installer und Updatepfad, UI-/Barrierefreiheitsabnahme, übrige MUSS-/SOLL-Punkte, Unternehmensidentität, Produktionsbetrieb und Lasttests.
