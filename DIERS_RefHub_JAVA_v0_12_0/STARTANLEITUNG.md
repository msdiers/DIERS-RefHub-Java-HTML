# Start- und Migrationsanleitung – PWA v0.12.0

## 1. Lokaler Einzelplatzbetrieb

Für den rein lokalen Betrieb ohne Teamserver genügt Python 3.11:

```powershell
Set-Location -LiteralPath 'C:\Pfad\zu\DIERS_RefHub_JAVA_v0_12_0'
py -3.11 -m http.server 8768 --bind 127.0.0.1
```

Öffne `http://127.0.0.1:8768/`. `localhost`/`127.0.0.1` gelten für Service Worker als sichere Entwicklungs-Origin. Nicht mit `file://` öffnen. Die private Bibliothek und Anhänge liegen lokal in IndexedDB dieses Browserprofils.

Der einfache `http.server` bietet keinen Word-Export. Für DOCX/DOTX im Export Studio muss die App vom lokalen `team_server.py` unter `http://127.0.0.1:8890/` oder `http://localhost:8890/` ausgeliefert werden (siehe nächster Abschnitt). Die Word-Endpunkte sind aus Sicherheitsgründen nicht für LAN-Clients verfügbar.

## 2. Lokalen Teamserver-Pilot starten

Der Teamserver ist ein optionaler Pilotdienst. Python 3.11 und die Standardbibliothek genügen; die lokale PWA braucht keine Paketinstallation.

1. Im Projektordner ein Administratorkonto mit einmaligem Token anlegen:

   ```powershell
   py -3.11 .\team_server.py create-user "RefHub Owner"
   ```

   Notiere die Benutzer-ID. Das ausgegebene Bearer-Token wird nur einmal angezeigt und muss vertraulich übermittelt werden.

2. Den Server lokal starten:

   ```powershell
   py -3.11 .\team_server.py serve --bind 127.0.0.1 --port 8890
   ```

3. Im selben Browser `http://127.0.0.1:8890/` öffnen und in **Mit mir geteilt** das Token eingeben. Eine Sammlung ist erst nach ausdrücklichem Anlegen und Hinzufügen von Mitgliedern sichtbar.

4. Weitere Konten durch die Serveradministration erstellen. Bestehende Tokens eines Kontos können rotiert und alle Tokens eines Kontos widerrufen werden:

   ```powershell
   $userId = 'PASTE-USER-ID-HERE'
   py -3.11 .\team_server.py create-user "RefHub Reader"
   py -3.11 .\team_server.py list-users
   py -3.11 .\team_server.py issue-token $userId
   py -3.11 .\team_server.py revoke-user $userId
   ```

Die Datenbank liegt standardmäßig unter `%LOCALAPPDATA%\DIERS RefHub\TeamServer-v0.5.0\team.sqlite3`. Dieser bisherige Ordnername bleibt absichtlich bestehen, damit ein Update von v0.5.0 dieselbe Teamdatenbank weiterverwendet. Für einen expliziten Datenpfad steht die globale Option `--db` vor dem Unterbefehl:

```powershell
py -3.11 .\team_server.py --db 'D:\RefHubData\team.sqlite3' serve --bind 127.0.0.1 --port 8890
```

### Netzbetrieb nur mit IT-Freigabe

Für eine nicht-loopback IPv4-Bindung verlangt der Server ein vertrauenswürdiges TLS-Zertifikat und den zugehörigen Schlüssel. Zertifikat, DNS-Name, Firewall, Dienstkonto und Schlüsselzugriff müssen durch die IT verwaltet werden:

```powershell
py -3.11 .\team_server.py --db 'D:\RefHubData\team.sqlite3' serve `
  --bind 0.0.0.0 --port 8890 --cert 'D:\RefHubTls\server.pem' --key 'D:\RefHubTls\server-key.pem'
```

Clients müssen den Zertifikatsnamen über HTTPS öffnen. Kein öffentlich erreichbares Netz, keine unverschlüsselte LAN-Freigabe und kein gemeinsamer SMB-Zugriff auf die SQLite-Datei. Der Pilot hat keine AD-/SSO-Integration, Diensthärtung, Lastabnahme oder Produktionsfreigabe. Tokens sind Bearer-Zugangsdaten; teile sie ausschließlich über einen genehmigten sicheren Kanal.

Ein konsistentes manuelles Datenbankbackup kann in ein noch nicht vorhandenes Ziel geschrieben werden:

```powershell
py -3.11 .\team_server.py --db 'D:\RefHubData\team.sqlite3' backup --output 'D:\RefHubBackups\team-2026-01-01.sqlite3'
```

Backups vertraulich verwahren. Backupplanung, Rotation, Wiederherstellung im Betriebsverfahren sowie Datei-/PDF-Sicherung sind nicht eingerichtet.

## 3. Freigaben, Rollen und Grenzen

- Sammlungen und Mitgliedschaften sind nicht automatisch öffentlich. Der Owner lädt Nutzer anhand ihrer Server-Benutzer-ID als **Leser** oder **Bearbeiter** ein.
- Nur explizit ausgewählte bibliografische Felder werden an eine Team-Sammlung gesendet. Private Notizen, Tags, Bewertungen und PDFs werden nicht automatisch freigegeben.
- Leser können Teamdaten lesen, nicht bearbeiten. Owner verwalten Mitglieder; Editor kann Referenzen ändern.
- Änderungen verwenden Revisionen und Idempotenz-IDs. Abweichende Serverrevisionen werden als Konflikt statt als stilles „last write wins“ behandelt.
- Offline-Outbox und Team-Snapshot liegen unverschlüsselt im Browserprofil. Widerruf wird serverseitig bei allen Anfragen geprüft; getrennte Offline-Kopien kann der Server nicht fernlöschen.
- Team-PDFs haben eine zusätzliche Leserfreigabe pro Datei: Owner/Bearbeiter können sie beim Teilen initial setzen und später ändern. Leser sehen und laden nur explizit freigegebene PDFs. Eine bereits heruntergeladene Kopie lässt sich durch Rechteentzug nicht zurückholen.
- Die Leserfreigabe ist rollenbasiert und gilt für alle Leser in der Sammlung; einzelne Leser pro PDF auszuwählen, ist nicht möglich.
- Gemeinsame CSL-Stile/klinische Daten und Wiederherstellung früherer Revisionen sind nicht verfügbar.

## 4. Bibliografischer Import, Recherche und Sicherung

- **Weitere Importoptionen** unterstützt BibTeX, RIS/EndNote/PubMed-NBIB und CSL-JSON. Die Datei wird lokal eingelesen und vor dem Speichern geprüft. Eindeutige DOI-/PMID-Dubletten werden übersprungen; unsichere Ähnlichkeiten werden nicht automatisch zusammengeführt.
- DOI-Import fragt Crossref und OpenAlex über deren offizielle öffentliche Schnittstellen ab. Nur die eingegebene DOI wird übertragen; private Bibliotheksfelder werden nicht gesendet. Die Datenquellen werden verglichen, fehlende Felder ergänzt und Konflikte in einer Vorschau angezeigt. Vor dem Speichern kann die alternative Angabe feldweise gewählt werden. Bei Netzwerk-, Rate-Limit- oder Quelldatenfehlern wird keine Referenz automatisch angelegt.
- BibTeX wird weiterhin nicht automatisch über externe Metadatenserver ergänzt. Fehlende Angaben bleiben leer.
- PubMed, Europe PMC und OpenAlex verwenden offizielle öffentliche Schnittstellen; Suchbegriffe werden an die ausgewählte Quelle gesendet. Scholar und ResearchGate öffnen sich im Browser, ohne Scraping oder Zugangsdatenübernahme.
- Der Full Text Finder sucht derzeit DOI-basiert über OpenAlex und Crossref. Fundstellen sind keine Rechte- oder Zugriffsbestätigung. Keine Paywall-Umgehung oder automatische PDF-Beschaffung.
- Klinische Bewertung ist eine lokale manuelle Aufzeichnung. Sie wird nicht in Team-Sammlungen übertragen.
- **Sicherung** exportiert den lokalen Browserstand. Browserdaten sind nicht automatisch verschlüsselt; regelmäßig sichern und Dateien vertraulich aufbewahren. Teamserver-Backups erfolgen getrennt über den Serverbefehl `backup`.
- Im Export Studio steht **Aktuelle Treffer/Ansicht** als Referenzumfang bereit. Er übernimmt beim Öffnen die IDs der derzeit gefilterten Bibliotheksansicht, einschließlich Suche und Gruppenansichten. Eine Ansicht ohne Treffer bleibt leer und wird nicht auf die gesamte Bibliothek erweitert.
- Ein gespeichertes Exportprofil kann zusätzlich den aktuellen Such- und Filterkontext als dynamische Kriterien sichern. Beim erneuten Ausführen werden diese Kriterien auf den aktuellen Datenbestand angewendet; Änderungen an Gruppenmitgliedschaften werden berücksichtigt.
- Für den PDF-Sammel-Export mindestens eine Referenz in der Bibliothek markieren. Der dann sichtbare Button **PDFs als ZIP exportieren** packt alle lokal angehängten PDFs der markierten Referenzen in ein ZIP; der Vorgang bleibt vollständig im Browser und ändert keine Bibliotheksdaten. Referenzen ohne PDF werden übersprungen und in der Erfolgsmeldung gezählt. Sind für die gesamte Auswahl keine PDFs vorhanden, erscheint eine verständliche Meldung. Bei Namensgleichheit werden Dateien im Archiv eindeutig nummeriert.
- Das ZIP verwendet unkomprimierte Einträge, damit PDF-Inhalte nicht unnötig erneut komprimiert werden. Sehr große Archive unterliegen dem verfügbaren Browser-Speicher und den Grenzen des ZIP32-Formats.
- Team-PDFs werden **nicht** zusammen mit einer Referenzfreigabe hochgeladen. In **Mit mir geteilt** zuerst die Teamreferenz öffnen, dann einen passenden privaten Anhang einzeln auswählen, die Leserfreigabe setzen und die Übertragung bestätigen. Owner/Bearbeiter können diese Freigabe je PDF später ändern oder die Teamkopie entfernen. Die private Originaldatei bleibt unverändert.
- Der Datei-Endpunkt verlangt bei jedem Abruf ein gültiges Bearer-Token, die Mitgliedschaft in der betreffenden Sammlung und für Leser die Freigabe dieser PDF; eine direkte URL umgeht diese Prüfungen nicht. Bestehende Dateien ohne ACL-Datensatz behalten für die Kompatibilität den bisherigen lesbaren Zustand.
- Der Teamserver prüft PDF-Struktur und Prüfsumme; pro Datei gelten maximal 8 MiB. Team-PDFs sind online verfügbar, werden nicht im Offline-Cache gespeichert und sind im Serverbackup der SQLite-Datenbank enthalten. Ein bereits heruntergeladener Dateikopie kann nicht durch Rechteentzug zurückgerufen werden.
- DOCX kann im Export Studio über den lokalen Teamserver aus der geprüften Vorschau erzeugt werden. Eigene DOTX-Vorlagen werden neben der Teamserver-Datenbank gespeichert; eine bestehende Dokumentvorlage muss für den Literaturlistenbereich die Marke `REFHUB_REFERENCES` enthalten. PDF-Ausgabe verwendet Word/LibreOffice am Server und muss in der jeweiligen Installation geprüft werden.

## 5. Migration aus RefHub-Schema 7

Nur eine **separate Kopie** der SQLite-Datei und des PDF-Ordners verwenden. Der Konverter öffnet die angegebene Datenbank read-only; der PWA-Alltagsbetrieb benötigt Python nicht, der einmalige Konvertierungsschritt Python 3.11:

```powershell
$copyDb = 'C:\Migration\RefHub_library.sqlite3'
$copyPdfs = 'C:\Migration\RefHub_PDFs'
$output = 'C:\Migration\DIERS_RefHub_Migration.json'
py -3.11 .\tools\export_sqlite_v7.py $copyDb --pdf-dir $copyPdfs --output $output
```

Der Konverter bricht bei unvollständigen Tabellen, Integritätsfehlern, nicht vorhandenen/ungültigen PDFs, Hashänderungen der Quelle oder vorhandener Zieldatei ab. Die resultierende Datei kann private Metadaten, klinische Bewertungen und Volltexte enthalten. Sie ist vertraulich zu behandeln und nicht an öffentliche Dienste zu übertragen. Im Browser **Import** wählen und den Dateiauswahl-/Ersetzungsdialog bestätigen. Bei mehr als 512 MiB bricht der Konverter ab.

## 6. Entwicklungsprüfung

```powershell
py -3.11 build_pwa.py
py -3.11 -m unittest discover -s tests -p 'test_*.py' -v
py -3.11 -m py_compile team_server.py build_pwa.py tools\generate_parity_matrix.py tools\package_release.py tests\test_team_server.py tests\test_migration_export.py
py -3.11 tools\generate_parity_matrix.py
py -3.11 tools\package_release.py
```

## 7. Offene Abnahme

v0.12.0 ist ein Pilot-/Entwicklungsstand. Nicht abgenommen sind unter anderem PDF-Konvertierung auf echten Word-/LibreOffice-Installationen, Word-Rendering mit Kundenvorlagen, Windows-Installation und Updatepfad, vollständiger Offline-/Reconnect- und Zweiclient-Konfliktablauf, Widerruf bereits zwischengespeicherter Offline-Kopien, Last mit Zielhardware, Unternehmensidentität/TLS, geplante Backups/Restore im Betrieb und Sicherheits-/Betriebsfreigabe. Details stehen in [TESTBERICHT_v0.12.0.md](./TESTBERICHT_v0.12.0.md) und [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv).
