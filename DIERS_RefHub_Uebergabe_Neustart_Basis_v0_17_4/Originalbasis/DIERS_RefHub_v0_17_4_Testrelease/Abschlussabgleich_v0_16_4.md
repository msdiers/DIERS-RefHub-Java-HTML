# Abschlussabgleich Word-Milestone v0.16.4

Grundlagen: ursprüngliches Lastenheft v1.0 (18.11.2026), insbesondere EXP-10 CSL-Zitierstile [SOLL], EXP-03/04 ff. statischer Export, Nennung des Live-Word-Add-ins als spätere Option; nachträglich priorisiert durch 02_SCOPE_0_16_WORD.md des Übergabepakets. Die dortige Mindestmatrix ist maßgeblich; kein neues freigegebenes Lastenheft. Teamserver/Offline-Team-Synchronisation (COL) und universeller Installer nicht Teil dieses Word-Abschlusses.

| Anforderung aus Word-Arbeitsauftrag | Nachweis / Status |
|---|---|
| 1. Suchen, dynamisch an Cursor zitieren | v0.16.2 Windows bestätigt; v0.16.3 Bearbeiten bestätigt. |
| 2. Persistenz und RefHub-Aktualisierung | v0.16.2/3 Windows bestätigt; geänderte Quelldaten zusätzlich automatisiert v0.16.4, Windows-Nachweis offen. |
| 3. Automatisch nur zitierte Quellen, entfernen/wiedereinfügen | v0.16.2/3 Windows bestätigt für Entfernen/Neunummerierung; Wiedereinfügen automatisiert, ergänzende Word-Abnahme offen. |
| 4. Echte CSL-Stile und zentraler Wechsel | Vier Stile, eigener unabhängiger In-Text-Stil/Locale, Disambiguierung, numerisch und Autor-Jahr automatisiert; Stilwechsel in Word v0.16.2 bestätigt. Neue Auswahl/Vorschau offen; keine Garantie aller Journalregeln oder Typkombinationen. |
| 5. Vorhandene Bibliothek ohne stillschweigende Quellenänderung/Dubletten | Read-only-Rendering, stabile UUID, bestehende Schema 7, HTTP-/Negativtests bestanden; Zitationsdubletten werden konsolidiert. |
| 6. Lokal/offline | Keine Cloud für CSL; lokaler laufender Dienst/Pandoc nötig. Ohne Dienst zuletzt gespeicherte Zitate lesbar und Fehler bei Update (v0.16.3 Nutzerprüfung bestanden). Offline-Neuberechnung ohne Bibliothek nicht unterstützt. |
| 7. Optionale Integration ohne Regression | 247 Python- und 68 JS-Skripte erfolgreich, darunter bestehende Export-/Clinical-Tests. Finale kurze Windows-Stichprobe offen. |
| Technologie und Deployment | Natives COM-Add-in, v0.16.2/3 Installation praktisch bestätigt. Neue Installer-Prüfungen statisch, Windows-Build v0.16.4 offen. Deinstallation nicht praktisch bestätigt. Kein integriertes EXE-Paket/Pandoc-Bundle. |
| Marker, Duplizieren, dokumentübergreifende Kopie | Innerhalb Dokument getestet/abgenommen. Dokumentübergreifendes Kopieren nicht freigegeben (fehlende Gruppenvariablen, Herkunft einzelner alter Marker nicht eindeutig); als bekannte Grenze zu akzeptieren, andernfalls weiterer Entwicklungsbedarf. |
| Bibliothekskonflikte/Fehler | UUID-Prüfung/fehlende Referenzen automatisiert; Word-Ausfall des Dienstes v0.16.3 bestätigt. Keine Garantie atomarer COM-Rollbacks. |
| Lokale Architektur/Datenschutz | Loopback, Host-/Origin-Schutz und Versionsprüfung vorhanden; keine kryptografische Dienstauthentifizierung. |
| Lizenz/Integration | Pandoc GPL, separat installiert, nicht mitgeliefert; CSL-Stile mit Lizenzangaben in den jeweiligen XML-Dateien. |

## Abschlussentscheidung
Abschlusskandidat, nicht eingefroren. Finale Windows-Abnahme und bewusste Akzeptanz der dokumentierten Restrisiken stehen aus. Insbesondere dokumentübergreifende Kopie nicht als bestanden werten. Keine vollständige Publikationskonformität sämtlicher CSL-Stile beanspruchen. Das ursprüngliche Lastenheft bleibt gültig; keine Abnahme von Teamserver- oder späteren Installationsanforderungen behauptet.
