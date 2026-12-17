# Änderungsliste – DIERS RefHub PWA v0.2.0

## Versionslinie

- Eigenständige Arbeitskopie `DIERS_RefHub_JAVA_v0_2_0` von v0.1.0 erstellt; die v0.1.0-Dateien und das v0.1.0-ZIP wurden nicht bearbeitet.
- Die originale aktive v0.16.6-Oberfläche bleibt UI-Ausgangspunkt.
- PWA-Titel, Statusmeldungen und Service-Worker-Cache werden als v0.2.0 erzeugt.

## Lokale Gruppenfunktionen

- Smart-Group- und Combination-Group-Endpunkte validieren Namen, IDs, Feldregeln, Operatoren und Quellgruppen.
- POST speichert neue Gruppen und aktualisiert vorhandene Gruppen mit derselben ID; Wiederholtes Speichern erzeugt keine Duplikate.
- Gruppennamen sind innerhalb der privaten Bibliothek ohne Beachtung der Groß-/Kleinschreibung eindeutig.
- Combination Groups dürfen nur existierende manuelle oder Smart Groups referenzieren.
- Eine Smart Group, die noch von einer Combination Group verwendet wird, kann nicht gelöscht werden. Fehler werden mit einem verständlichen HTTP-Status und einer Meldung zurückgegeben.
- Manuelle Gruppen können nicht stillschweigend umbenannt oder entfernt werden, wenn dadurch eine Combination Group ihre Quelle verlieren würde.

## Weiterhin offen

- Referenzzusammenführung, vollständige Import-/Exportformate, Recherche-/Volltextconnectoren, klinische Workflows, Word-Integration und Teamserver sind nicht Teil dieses Releases.
- Die Anforderungsmatrix enthält weiterhin den tatsächlichen Stand je Anforderung; nicht umgesetzte Funktionen sind nicht als bestanden markiert.
- Das vollständige v0.17.4-Testarchiv und 88 historische Testdateien fehlen weiterhin im bereitgestellten Arbeitsbereich.
