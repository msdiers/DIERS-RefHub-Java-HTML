# Änderungsliste – DIERS RefHub PWA v0.10.0

## Lokaler Word- und DOTX-Export

- Die bestehende Exportvorschau kann als DOCX über den lokalen Teamserver heruntergeladen werden.
- Die mitgelieferte `ExportTemplate.dotx` bleibt unverändert; jede Ausgabe ist ein neuer Download.
- Eigene DOTX-Vorlagen können importiert und anhand ihres SHA-256-Inhaltsnamens wiederverwendet werden.
- Vorlagen werden als ZIP/OXML geprüft, auf 5 MB komprimierte und 20 MB entpackte Größe begrenzt und außerhalb des Bibliotheksbestands im Teamserver-Datenordner gespeichert.
- Vorlagen mit vorhandenem Dokumenttext müssen die Einfügemarke `REFHUB_REFERENCES` enthalten. Beim Export bleibt der übrige Vorlageninhalt erhalten.
- PDF-Ausgabe verwendet den vorhandenen lokalen Word-/LibreOffice-Konverter. Eine echte Office-Konvertierung muss in der Zielumgebung abgenommen werden.
- Die Word-Routen akzeptieren ausschließlich Loopback-Hosts (`localhost`/`127.0.0.1`) und passende Origins; sie sind nicht für den Teamserver-LAN-Betrieb freigegeben.

## Version und Umfang

- PWA-Build, Teamserver-Health und Startmeldungen sind auf v0.10.0 aktualisiert.
- v0.9.0 und frühere Arbeitskopien bleiben unverändert.
- Der Stand bleibt ein Pilot-/Entwicklungsrelease. Windows-Installation, Produktionsidentität/TLS, vollständige Abnahme des PDF-Konverters, weitere Lastenheftpunkte und Betriebsfreigabe sind offen.
