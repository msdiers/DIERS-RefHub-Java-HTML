# Änderungsliste – DIERS RefHub PWA v0.1.0

## Neue unabhängige Versionslinie

- Neue Arbeitskopie `DIERS_RefHub_JAVA_v0_1_0` erstellt; bereitgestelltes Original und Übergabepaket nicht geändert.
- Die aktive HTML-Oberfläche v0.16.6 ist die UI-Basis. Fiktive Startdatensätze wurden aus der ausgelieferten PWA entfernt.
- PWA-App-Shell, Webmanifest und Service Worker hinzugefügt. Nur statische Assets werden gecached.

## Browserdaten

- IndexedDB als private lokale Bibliotheksdatenbank und Blob-Speicher für PDF-Anhänge eingeführt.
- Bibliotheks-, Gruppen- und Arbeitsbereichsrouten werden lokal verarbeitet; nicht portierte Routen liefern explizite HTTP-Fehler statt lokaler Datenübertragung.
- Schreibvorgänge erhalten eine atomare Revisionsprüfung gegen veraltete Tabs.
- JSON-Sicherung/Wiederherstellung und read-only Konverter für Schema-7-Kopien ergänzt.

## Grenzen / nicht als behoben ausgewiesen

- Die PWA-Portierung ist unvollständig; die codegestützte [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) markiert 71 Anforderungen einzeln.
- Teamserver, ACL, Sync, Word-Brücke, klinische API, Recherche, Full Text Finder und vollständige Exportformate sind nicht portiert.
- TEAM-WORD-01, INST-DEP-01 und sonstige offene Befunde aus v0.17.4 werden nicht als behoben dargestellt.
- Der exakt referenzierte v0.17.4-ZIP-Quellarchiv fehlt im bereitgestellten Arbeitsbereich. 88 im Manifest gelistete historische Tests sind in der entpackten Quelle nicht vorhanden.
- Keine produktive Datenbank, PDF-Datei, Zugangsinformation oder Word-Dokumentbindung wurde in das Paket aufgenommen.
