# Start- und Migrationsanleitung – PWA v0.4.0

## 1. Entwicklungsstart auf Windows

Die normale Arbeitsplatzanwendung benötigt keinen lokalen Python-Backendprozess. Für eine lokale Entwickler-Vorschau kann ein statischer HTTP-Server verwendet werden:

```powershell
Set-Location -LiteralPath 'C:\Pfad\zu\DIERS_RefHub_JAVA_v0_4_0'
py -3.11 -m http.server 8768 --bind 127.0.0.1
```

Im Browser `http://127.0.0.1:8768/` öffnen. Den Server mit `Ctrl+C` beenden. `localhost`/`127.0.0.1` sind für Service Worker als sichere Entwicklungs-Origin zugelassen. **Die Dateien nicht mit `file://` öffnen.**

Für den Arbeitsplatzbetrieb die statischen Dateien über eine interne HTTPS-Origin bereitstellen. Keine produktive HTTP-Freigabe in einem gemeinsam erreichbaren Netz verwenden. Die PWA kann nach dem ersten Online-Aufruf die App-Shell offline starten. Recherche benötigt eine Verbindung zu den ausgewählten öffentlichen APIs; lokale Bibliotheks- und Bewertungsdaten bleiben im Browser.

## 2. Bibliografischer Import und Export

- **Weitere Importoptionen** enthält BibTeX, RIS/EndNote/PubMed-NBIB und CSL-JSON. Die Datei wird lokal eingelesen und vor dem Speichern in einer Vorschau geprüft.
- Eindeutige DOI-/PMID-Dubletten werden übersprungen; unsichere Ähnlichkeiten werden zur Prüfung zurückgestellt. Es werden keine Datensätze automatisch zusammengeführt.
- BibTeX-Dateien werden in dieser PWA nicht automatisch über externe Metadatenserver ergänzt. Fehlende Angaben bleiben leer.
- Im Export Studio stehen CSV, TSV, RIS und BibTeX zur Verfügung. CSL-JSON kann Referenzfelder und die unterstützte RefHub-Erweiterung mitführen, aber keine lokale ID oder PDF-Anhänge.
- **Sicherung** exportiert den vollständigen lokalen Browserstand einschließlich PDF-Anhängen. Bewahre die Datei vertraulich und außerhalb des Browserprofils auf.
- DOCX-/PDF-Dokumenterzeugung, Exportvorlagen und Speicherziele sind in v0.4.0 nicht angebunden.

## 3. Recherche und Volltextsuche

- PubMed, Europe PMC und OpenAlex werden über ihre offiziellen öffentlichen Schnittstellen abgefragt. Suchbegriffe werden an die ausgewählte Quelle gesendet; maximal 1.000 Ergebnisse pro Recherche werden unterstützt.
- Boolesche/Feldsyntax wird unverändert an die jeweilige Quelle übergeben; ihre Bedeutung ist plattformabhängig. Rechercheprotokolle einschließlich Abfrage, Quelle, Filtern und Ergebniszahlen werden lokal gespeichert.
- Scholar- und ResearchGate-Suchen öffnen die jeweilige Website im Browser. RefHub greift weder auf Konten/Cookies zu noch führt es Scraping aus.
- Der Full Text Finder sucht derzeit nur nach DOI über OpenAlex und Crossref. Fundstellen sind Hinweise, keine Rechte- oder Zugriffsbestätigung. Keine Paywall-Umgehung und kein automatischer PDF-Abruf.
- Einen rechtmäßig bezogenen PDF-Volltext kannst du im Full Text Finder manuell auswählen und der Referenz zuordnen. Titel und Identität der manuell ausgewählten Datei müssen geprüft werden.

## 4. Klinische Bewertung

Der optionale Bereich wird unter **Einstellungen → Klinische Bewertung** ein-/ausgeblendet. Schemata, Projekte, Bewertungen, Konsensentscheidungen und Auditdaten sind lokale manuelle Aufzeichnungen. Unterschiedliche Bewertungen bleiben getrennt; Konsens muss ausdrücklich erfasst werden. Berichte enthalten beschreibende Zählungen und sind keine automatische Evidenzbewertung. Neue Browserbackups enthalten diese Daten.

## 5. Private Daten und Sicherung

Die Bibliothek und PDF-Anhänge liegen im Browserprofil der aktuellen Origin. Sie werden nicht an den im Original vorhandenen Server übertragen. Die Speicherung ist nicht automatisch verschlüsselt; Schutz des Windows-Benutzerprofils und der Geräteverschlüsselung bleibt erforderlich.

1. Oben **Sicherung** wählen und die heruntergeladene JSON-Datei außerhalb des Browserprofils ablegen.
2. Regelmäßig eine neue Sicherung erstellen, insbesondere vor Browser-, Geräte- oder Origin-Wechseln.
3. **Import** ersetzt die aktuelle lokale Bibliothek, PDFs, Einstellungen und Arbeitsbereichsdaten nach einer Bestätigung. v0.4.0-Backups enthalten außerdem klinische Daten; ältere Backups ohne klinischen Abschnitt verändern vorhandene klinische Daten nicht. Vorher sichern.
4. Browserdaten nicht löschen, bevor eine exportierte Sicherung geprüft wurde.

Ein Browser kann eine dauerhafte Speicherreservierung ablehnen. Die Statuszeile zeigt die Einschränkung an; eine Sicherung bleibt notwendig.

## 6. Einmalige Migration aus RefHub-Schema 7

Nur eine **separate Kopie** der SQLite-Datei und des PDF-Ordners verwenden. Der Konverter öffnet die angegebene Datenbank read-only. Der PWA-Alltagsbetrieb benötigt Python nicht; nur dieser einmalige Konvertierungsschritt benötigt Python 3.11 mit Standardbibliothek.

Beispiel mit einem kopierten Profil:

```powershell
$copyDb = 'C:\Migration\RefHub_library.sqlite3'
$copyPdfs = 'C:\Migration\RefHub_PDFs'
$output = 'C:\Migration\DIERS_RefHub_Migration.json'
py -3.11 .\tools\export_sqlite_v7.py $copyDb --pdf-dir $copyPdfs --output $output
```

Die Quelle muss Schema 7 sein. Der Konverter bricht bei unvollständigen Tabellen, Integritätsfehlern, nicht vorhandenen oder ungültigen PDF-Dateien, Hashänderungen der Quelle oder vorhandener Zieldatei ab. Er überschreibt keine Zieldatei. Anwendungszustand, klinische Tabellen, Word-Bibliothekskennung und PDF-Zuordnungen werden in das Migrationspaket übernommen; offensichtliche Credential-Schlüssel werden ausgelassen.

Die resultierende Datei kann private Metadaten, klinische Bewertungen und Volltexte enthalten. Sie ist vertraulich zu behandeln und nicht per E-Mail oder an öffentliche Dienste zu übertragen. Im Browser **Import** wählen und den Dateiauswahl-/Ersetzungsdialog bestätigen. Klinische SQLite-Tabellen werden in den lokalen Bewertungsbereich übernommen. Bei mehr als 512 MiB bricht der Konverter ab; große Archive benötigen eine spätere streamingfähige Migration.

## 7. Nicht enthaltene Funktionen

v0.4.0 ist ein Entwicklungsstand, kein Arbeitsplatzrelease. Batch-Import/Gruppenziel für Recherchetreffer, Fehler-/Rate-Limit-Abnahme, PMID-/Titelsuche für Volltexte, automatische PDF-Prüfung/-Zuordnung, PDF-Textindex/OCR, DOCX-/PDF-Dokumentexport, Referenzzusammenführung, vollständige Exportparität, Teamserver, ACL/Freigaben, Sync und Word-Integration sind offen. Die Originalquellen bleiben zur Code-Parität im Ordner `original-v0.17.4`; sie werden nicht automatisch als PWA-Backend aktiviert.
