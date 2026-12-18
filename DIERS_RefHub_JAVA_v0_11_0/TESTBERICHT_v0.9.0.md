# Testbericht – DIERS RefHub PWA v0.9.0

## Ergebnis

Der DOI-Metadatenablauf wurde mit isolierten Browser-Fixtures gegen simulierte Crossref- und OpenAlex-Antworten geprüft. Netzwerkzugriffe auf echte Provider waren für diese Prüfung nicht erforderlich. v0.9.0 bleibt ein Pilot-/Entwicklungsstand.

## Prüfungen

| Prüfung | Ergebnis |
|---|---|
| `py -3.11 build_pwa.py` | Erfolgreich; erzeugte PWA zeigt v0.9.0 |
| `py -3.11 -m unittest discover -s tests -p 'test_*.py' -v` | 9 bestehende Server-/Migrationsprüfungen bestanden |
| `py -3.11 -m py_compile team_server.py build_pwa.py tools\generate_parity_matrix.py tools\package_release.py tests\test_team_server.py tests\test_migration_export.py` | Erfolgreich |
| `GET /v1/health` | HTTP 200; API-Version 0.9.0 |
| DOI-Format | Ungültiger Text wurde vor dem Metadatenabruf abgewiesen |
| Crossref + OpenAlex | Vorschau enthält beide Quellen; fehlende Werte werden ergänzt und abweichende Titel als Konflikt angezeigt |
| Nutzerbestätigung | Alternative Quellenangabe wurde feldweise gewählt und in der lokalen Bibliothek gespeichert |
| Dubletten | Wiederholter DOI-Import fand die gespeicherte Referenz statt eine zweite anzulegen |
| OpenAlex `display_name` | Als Titel-Fallback geprüft, wenn `title` fehlt |
| Anbieterfehler | Simuliertes HTTP 429 von Crossref und OpenAlex zeigt den jeweiligen Rate-Limit-Hinweis; ohne erfolgreiche Quelle wird keine Referenz angelegt |

Die Metadatenantworten waren synthetische Fixtures. Damit sind Parsing, Vergleich und UX getestet, nicht die aktuelle Verfügbarkeit oder inhaltliche Qualität der Live-Provider.

## Nicht abgenommen

- Die gesamte Quellenabdeckung aus dem Lastenheft (unter anderem PubMed-/DOI-Registrierungsdienst-Abgleich), Massen-DOI-Import und PDF-Metadatenidentifikation bleiben offen.
- Word-/DOTX-Export, Windows-Installer/Updatepfad, umfassende UI-Abnahme, Last- und Unternehmensbetrieb sowie Produktions-/Sicherheitsfreigabe sind nicht Teil dieses Releases.
