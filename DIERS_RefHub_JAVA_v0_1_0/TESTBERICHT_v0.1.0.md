# Testbericht – DIERS RefHub PWA v0.1.0

## Umgebung

- Windows PowerShell, Python 3.11.6
- Browser-Ende-zu-Ende-Prüfung mit dem integrierten Playwright-Browser
- Kein lokales Node.js und kein lokaler Playwright-Chromium-Browser installiert
- Synthetische Bibliotheks-/PDF-Testdaten; keine produktiven Daten

## Reproduzierbare lokale Prüfungen

Im Projektordner:

```powershell
py -3.11 build_pwa.py
py -3.11 -m unittest discover -s tests -p 'test_migration_export.py' -v
py -3.11 tools\generate_parity_matrix.py
py -3.11 tools\package_release.py
```

Ergebnisse:

| Prüfung | Ergebnis |
|---|---:|
| PWA-Generierung aus aktiver v0.16.6-Oberfläche | bestanden |
| Schema-7-Konverter: IDs, Sequenz, Word-Bibliothekskennung, Klinikdaten und PDF-Hash | bestanden |
| Schema ungleich 7 | abgelehnt |
| Fehlender PDF-Anhang | atomar abgebrochen |
| Vorhandene Zieldatei | nicht überschrieben |
| Python-Unittests | 4/4 bestanden |
| Anforderungs-/Codepfadmatrix | 71 Zeilen erzeugt |
| Release-ZIP und SHA-256-Manifest | 326 ZIP-Einträge geprüft; 325 Manifest-Prüfsummen stimmen |

Die Python-Prüfung nutzt eine synthetische Schema-7-Datenbank. Es gab keine produktive SQLite-Datei, die migriert werden konnte.

## Browser- und DOM-Prüfungen

Statischer Entwicklerstart:

```powershell
py -3.11 -m http.server 8765 --bind 127.0.0.1
```

Tatsächlich im integrierten Browser geprüft:

- Hauptseite lädt mit Titel `DIERS RefHub — PWA v0.1.0`; die ursprüngliche Drei-Spalten-Oberfläche, Navigation und Bibliothekstabelle sind im DOM vorhanden.
- Leere Erstinstallation zeigt null Datensätze, keine fiktiven Seed-Referenzen und keinen alten API-Dienst-Warnbanner.
- IndexedDB-Datenbank `diers-refhub-java` wird angelegt; Bibliothek bleibt nach Laden eines zweiten Tabs verfügbar.
- Ein synthetischer localStorage-Wert und eine importierte Bibliothek blieben nach einem Seitenneustart erhalten.
- Lokaler Bibliotheks-Speichervorgang liefert HTTP 200 und Revision 1.
- Doppelte Referenzlaufnummer wird mit HTTP 400 abgelehnt; bestehender Datensatz bleibt erhalten.
- Zwei Tabs mit gleicher Basisrevision: erster Schreibvorgang wird gespeichert; veralteter zweiter Schreibvorgang wird mit HTTP 409 abgewiesen.
- Browser-Sicherung mit synthetischem Datensatz und PDF wurde erzeugt und wiederhergestellt; Referenz, Arbeitsbereich, Einstellung und PDF-Inhalt blieben erhalten.
- Import einer Sicherung mit falscher PDF-Prüfsumme wurde abgewiesen; der vorherige Bibliotheksinhalt blieb unverändert.
- Service Worker ist aktiv und die statische App-Shell liegt in einem versionierten Cache. API-Routen werden vom Service Worker ausgenommen.
- Nach Stoppen des statischen Origins wurde die kontrollierte Browserseite neu geladen. Oberfläche und IndexedDB waren verfügbar; der lokale `/api/library`-Adapter lieferte HTTP 200. Der statische Origin war während der Prüfung nicht erreichbar.

Die Browserdaten wurden synthetisch angelegt. Eine Windows-Word-/COM-Prüfung wurde nicht ausgeführt.

## Nicht ausgeführt / offene Nachweise

- Der Offline-Neustart wurde mit gestopptem statischem Origin geprüft, nicht mit global deaktivierter Netzwerkverbindung. Der Offline-Statusindikator bei `navigator.onLine=false` wurde nicht geprüft.
- Browserprofil-Restore und Import über den tatsächlichen Dateiauswahldialog wurden nicht als Abnahme ausgeführt. Die Sicherungs-/Restore-Funktionen wurden synthetisch über die Browser-API geprüft.
- Zwei echte Benutzerkonten, Team-ACL, Sync, Queue, Widerruf, Konfliktauflösung über Benutzer: nicht portiert.
- Klinische Bewertungsworkflows, externe Recherche, Volltextsuche, vollständige Export-/CSL- und Word-Funktionen: nicht portiert.
- Quoten, Eviction, sehr große PDFs, 100.000 Referenzen, Mehrtab-Performance und 20 parallele Benutzer: nicht getestet.
- TLS, produktives Unternehmensnetz, Serverbackup/Restore, Sicherheitsreview und Windows-Word-Add-in: nicht getestet.
- Der historische v0.17.4-Bericht dokumentiert seine damaligen Ergebnisse; diese wurden nicht als neue PWA-Tests gezählt.

## Integrität der bereitgestellten Ausgangsdateien

Das Manifest `Originalbasis/DATEIEN_SHA256.txt` enthält 386 Pfade. Im bereitgestellten entpackten Releaseordner liegen 298 Dateien; alle 298 entsprechen dem Manifest nach Normalisierung der Windows-CRLF-Zeilenenden. 88 gelistete historische Tests fehlen. Das Manifest referenziert außerdem `DIERS_RefHub_v0_17_4_Testrelease.zip`, das nicht vorhanden ist. Das einzige weitere ZIP im Übergabepaket ist ein älteres v0.17-Übergabepaket mit einer v0.16.6-Release-ZIP und kein vollständiges v0.17.4-Quellarchiv. Daher wird die Quelle als manifestabgeglichene vorhandene Kopie, nicht als vollständig archivverifiziert, ausgewiesen.

## Freigabestatus

v0.1.0 ist ein technisch lauffähiger PWA-Grundstand, aber keine Funktionsparitäts-, Sicherheits- oder Produktfreigabe. Die offene Parität ist in [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) einzeln markiert.
