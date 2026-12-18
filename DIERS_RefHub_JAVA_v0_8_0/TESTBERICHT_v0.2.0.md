# Testbericht – DIERS RefHub PWA v0.2.0

## Umgebung und Umfang

- Windows PowerShell, Python 3.11.6
- Browser-Ende-zu-Ende-Prüfung mit dem integrierten Playwright-Browser
- Kein lokales Node.js und kein lokaler Playwright-Chromium-Browser installiert
- Synthetische Bibliotheks-/Gruppendaten; keine produktiven Daten
- v0.2.0-Schwerpunkt: lokale Smart-/Combination-Groups, Integrität, Konflikte und Offlineverhalten

## Reproduzierbare lokale Prüfungen

Im Projektordner:

```powershell
py -3.11 build_pwa.py
py -3.11 -m unittest discover -s tests -p 'test_*.py' -v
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
| Release-ZIP und SHA-256-Manifest | 326 ZIP-Einträge geprüft; 325 Manifest-Prüfsummen |

Die Python-Migrationsprüfung nutzt eine synthetische Schema-7-Datenbank. Es gab keine produktive SQLite-Datei, die migriert werden konnte.

## Gruppen-, Integritäts- und Konfliktprüfungen im Browser

Der finale Build wurde auf einem frischen Origin (`127.0.0.1:8767`) geprüft. Die Gruppen wurden über die originale Oberfläche angelegt und bearbeitet; ungültige Fälle wurden zusätzlich direkt gegen den lokalen API-Adapter geprüft.

- Smart Group erstellt und anschließend mit derselben ID bearbeitet: genau eine Gruppe blieb bestehen; geänderter Name und Regelwert wurden nach Reload angezeigt.
- Ungültiges Smart-Group-Feld wurde mit HTTP 400 abgewiesen.
- Bibliotheksweit doppelter Gruppenname ohne Beachtung der Groß-/Kleinschreibung wurde mit HTTP 409 abgewiesen.
- Combination Group erstellt und mit derselben ID bearbeitet: keine Duplikate; geänderter Name und `INTERSECTION`-Operation blieben erhalten.
- Ungültige Combination-Operation: HTTP 400; nicht vorhandene Quelle: HTTP 409; doppelte Quelle: HTTP 400.
- Löschen einer Smart Group, die von einer Combination Group verwendet wird: HTTP 409.
- Umbenennen einer manuellen Quellgruppe, solange eine Combination Group darauf verweist: HTTP 409; Gruppenname und Referenzzuordnung blieben unverändert.
- Löschen einer manuellen Gruppe, die noch einer Referenz zugeordnet ist: HTTP 400; Bibliothekszustand blieb unverändert.
- Mehrtab-Konflikt: Tab 2 speicherte mit Revision 7. Der veraltete Tab (Revision 6) erhielt HTTP 409; im aktuellen Stand war seine nicht gespeicherte Gruppe nicht vorhanden.

## Offline- und Persistenzprüfung

- Service Worker kontrollierte die Seite; die versionierte Cache-Shell enthielt `index.html` und `pwa-bootstrap.js`.
- Nach Stoppen des statischen Origins wurde die Seite neu geladen. Die originale Oberfläche startete aus dem Cache, IndexedDB blieb verfügbar und lokale API-Aufrufe funktionierten.
- Eine synthetische Smart Group wurde bei gestopptem Origin lokal angelegt (HTTP 201), über den lokalen Adapter gelesen und nach einem weiteren Reload weiterhin in der Oberfläche angezeigt. Ein eindeutiger, nicht gecachter Netzwerk-Probeaufruf schlug mit `net::ERR_FAILED` fehl, wodurch die Nichtverfügbarkeit des Origins bestätigt wurde.
- `navigator.onLine` blieb bei dieser Loopback-Prüfung `true`; ein global deaktivierter Netzwerkadapter und der Status bei `navigator.onLine=false` wurden nicht geprüft.
- Die Offline-Testgruppe wurde anschließend entfernt. Abschließende lokale Kontrolle: null Referenzen, null manuelle Gruppen, null Smart Groups und null Combination Groups; Browser-Preferences der synthetischen Testsession waren gelöscht.

## Nicht ausgeführt / offene Nachweise

- Browserprofil-Restore und Import über den tatsächlichen Dateiauswahldialog wurden nicht als Abnahme ausgeführt. Die Sicherungs-/Restore-Funktionen wurden in v0.1.0 synthetisch über die Browser-API geprüft.
- Zwei echte Benutzerkonten, Team-ACL, Sync, Queue, Widerruf, Konfliktauflösung über Benutzer: nicht portiert.
- Klinische Bewertungsworkflows, externe Recherche, Volltextsuche, vollständige Export-/CSL- und Word-Funktionen: nicht portiert.
- Quoten, Eviction, sehr große PDFs, 100.000 Referenzen, Mehrtab-Performance und 20 parallele Benutzer: nicht getestet.
- TLS, produktives Unternehmensnetz, Serverbackup/Restore, Sicherheitsreview und Windows-Word-Add-in: nicht getestet.
- Der historische v0.17.4-Bericht dokumentiert seine damaligen Ergebnisse; diese wurden nicht als neue PWA-Tests gezählt.

## Integrität der bereitgestellten Ausgangsdateien

Das Manifest `Originalbasis/DATEIEN_SHA256.txt` enthält 386 Pfade. Im bereitgestellten entpackten Releaseordner liegen 298 Dateien; alle 298 entsprechen dem Manifest nach Normalisierung der Windows-CRLF-Zeilenenden. 88 gelistete historische Tests fehlen. Das Manifest referenziert außerdem `DIERS_RefHub_v0_17_4_Testrelease.zip`, das nicht vorhanden ist. Das einzige weitere ZIP im Übergabepaket ist ein älteres v0.17-Übergabepaket mit einer v0.16.6-Release-ZIP und kein vollständiges v0.17.4-Quellarchiv. Daher wird die Quelle als manifestabgeglichene vorhandene Kopie, nicht als vollständig archivverifiziert, ausgewiesen.

## Freigabestatus

v0.2.0 ist ein technischer PWA-Grundstand mit verifizierten lokalen Gruppenoperationen und Offline-Persistenz. Es ist keine vollständige Funktionsparitäts-, Sicherheits- oder Produktfreigabe. Die offenen Anforderungen sind in [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) einzeln markiert.
