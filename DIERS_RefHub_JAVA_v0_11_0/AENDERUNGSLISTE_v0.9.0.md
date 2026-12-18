# Änderungsliste – DIERS RefHub PWA v0.9.0

## DOI-Metadatenimport

- Der vorhandene DOI-Import fragt Crossref und OpenAlex über deren offizielle öffentliche Schnittstellen ab.
- DOI- oder doi.org-Eingaben werden vor einer Anfrage validiert; die Anfragen enthalten ausschließlich die DOI, keine privaten Bibliotheksfelder.
- Crossref wird als primäre Quelle angezeigt. OpenAlex ergänzt fehlende Felder; widersprüchliche Angaben werden in einer Vorschau markiert und können feldweise übernommen werden.
- Eine Referenz wird erst nach ausdrücklicher Nutzerbestätigung in der lokalen IndexedDB gespeichert. Bereits gespeicherte DOIs werden als Dubletten erkannt.
- Netzwerkfehler, Rate-Limits, ungültige Antworten und übergroße Antworten führen zu einer sichtbaren Fehlermeldung. Kein Ergebnis wird automatisch gespeichert.
- OpenAlex-Metadaten unterstützen sowohl `display_name` als auch das alternative `title`-Feld.

## Version und Umfang

- PWA, Build-Ausgabe und Teamserver-Health aktualisiert auf v0.9.0.
- v0.8.0 und der Originalsnapshot bleiben unverändert. Team-PDF-Leserrechte und bisherige Teamserverdaten bleiben erhalten.
- Vollständiger Word-/DOTX-Export, Windows-Installation, SOLL-Anforderungen und Produktionsabnahme bleiben offen.
