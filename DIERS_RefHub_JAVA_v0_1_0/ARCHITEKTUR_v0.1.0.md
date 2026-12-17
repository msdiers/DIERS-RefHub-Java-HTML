# Architekturentscheidungen – PWA v0.1.0

## Ausgangsbasis und Integrität

Die aktive Oberfläche stammt aus `original-v0.17.4/DIERS_RefHub_v0_16_6.html`. Der Originalordner wurde kopiert und nicht verändert. `build_pwa.py` erzeugt daraus die PWA-Dateien und trennt die beiden Inline-Skripte in klassische Skriptdateien aus.

Das im Übergabepaket referenzierte Archiv `DIERS_RefHub_v0_17_4_Testrelease.zip` ist nicht vorhanden. Der mitgelieferte SHA-Katalog listet 386 Dateien; 298 Dateien liegen im entpackten Release-Ordner und stimmen nach CRLF-Normalisierung mit dem Katalog überein. 88 gelistete historische Tests fehlen. Das zusätzlich vorhandene ZIP `DIERS_RefHub_Uebergabepaket_v0_17.zip` ist ein älteres Übergabepaket, kein v0.17.4-Vollrelease. Deshalb wird der Quellstand nicht als vollständig archivverifiziert bezeichnet.

## Browser-Client

- IndexedDB ist der primäre lokale Datenspeicher für Bibliotheksobjekt, Anhänge, Arbeitsbereiche, Einstellungen und Sicherungssnapshots.
- Ein kleiner synchroner `localStorage`-Kompatibilitätsadapter hält die vorhandene UI-Logik lauffähig. Schreibvorgänge werden in IndexedDB persistiert; Fehler werden als Statuswarnung signalisiert.
- PDFs werden in IndexedDB als `Blob` gehalten. OPFS und SQLite-WASM wurden in diesem Stand nicht integriert; für sehr große Archive ist die Leistung noch nicht gemessen.
- Eine Revisionsnummer wird bei Schreibvorgängen atomar geprüft. Ein veralteter Browser-Tab erhält HTTP 409, statt einen neueren Bibliotheksstand still zu überschreiben. Die Konfliktlösung erfolgt vorerst durch Neuladen und erneutes Anwenden der Benutzeränderung.
- Die Browser-Persistenz wird angefragt, ist jedoch nicht garantiert. Der Browser kann Speicher bei Quoten-/Profilproblemen entfernen. Regelmäßige externe Sicherungen bleiben erforderlich.
- Ein neuer Browser-Origin sieht keine Daten eines anderen Origins. Origin-Wechsel müssen über ein Sicherungspaket migriert werden.

## Offline und Servergrenzen

Der Service Worker cached die statische App-Shell und statische UI-Dateien. Er cached weder `/api/`-Antworten noch authentifizierte Inhalte. Die derzeitigen lokalen Adapterrouten verarbeiten Daten im Browser. Nicht portierte Routen liefern einen expliziten Fehler und leiten private Nutzdaten nicht an einen Server weiter.

Der zentrale Python-Teamserver ist in v0.1.0 noch nicht an die PWA angebunden. Rollen, ACL, Team-Queue, Konfliktauflösung über Benutzer, serverseitiges Audit, Widerruf, TLS und Team-Dateirechte sind daher nicht nachgewiesen. Die privaten Browserdaten werden nicht synchronisiert.

## Migration und Wiederherstellung

`tools/export_sqlite_v7.py` liest eine **Kopie** der SQLite-Schema-7-Bibliothek ausschließlich lesend. Der Konverter prüft SQLite-Integrität, Tabellen, IDs, Laufnummern, PDF-Signaturen und Hashes, übernimmt die bibliografischen und klinischen Tabellen sowie PDFs in eine lokale JSON-Datei und prüft nachher erneut den Quellhash. Schlüssel, deren Namen auf Token, Passwort, Zugangsdaten oder Geheimnisse hindeuten, werden ausgelassen.

Die PWA importiert die Migrationsdatei erst nach Bestätigung. Formate, Hashes und PDF-Zuordnungen werden vor einer atomaren IndexedDB-Transaktion validiert. Der Import ersetzt die aktuelle private PWA-Bibliothek. Teamdatenbanken, Teamcache und Word-Dokumente sind keine Quelle dieser Migration.

Die aktuell eingebettete JSON-Sicherung ist auf 512 MiB begrenzt. Sie wurde nicht mit großen produktiven Bibliotheken oder sehr großen PDF-Beständen getestet. Sicherungs-/Restore-Tests mit realen Daten sind nicht erfolgt.

## Word und externe Recherche

Die ursprünglichen Word-, CSL- und Recherchequellen verbleiben als Referenz. Die PWA enthält noch keine native Word-Brücke und portiert keine Pandoc-/COM-Ausführung. Die bestehende TEAM-WORD-01-Lücke aus v0.17.4 bleibt offen. Externe Recherche- und Full-Text-Aufrufe sind in diesem Stand nicht implementiert.
