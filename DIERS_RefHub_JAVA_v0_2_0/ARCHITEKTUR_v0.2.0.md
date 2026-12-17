# Architekturentscheidungen – PWA v0.2.0

## Ausgangsbasis und Integrität

v0.2.0 ist eine neue Kopie des v0.1.0-Stands. Die aktive Oberfläche aus `original-v0.17.4/DIERS_RefHub_v0_16_6.html` bleibt die verbindliche UI-Basis. Der im Übergabepaket referenzierte vollständige v0.17.4-ZIP-Quellstand fehlt weiterhin; 298 vorhandene Dateien wurden zuvor mit dem Manifest abgeglichen, 88 historische Tests fehlen.

## Browser-Client und Gruppenmodell

- IndexedDB bleibt der private Datenspeicher; es wird kein dauerhaftes Arbeitsplatz-Python-Backend eingeführt.
- Smart Groups und Combination Groups werden in der Bibliothek zusammen mit ihrer Revision persistiert.
- Gruppenänderungen laufen über dieselbe atomare Revisionsprüfung wie Bibliotheksänderungen. Schreibkonflikte überschreiben keine neuere Revision.
- Smart-Group-Regeln sind auf die von der Originaloberfläche unterstützten Felder und Operatoren begrenzt. Combination-Group-Quellen müssen existierende manuelle oder Smart Groups sein.
- Bibliotheksweit eindeutige Gruppennamen werden ohne Beachtung der Groß-/Kleinschreibung geprüft. Gruppenabhängigkeiten verhindern das Löschen oder Ändern einer noch verwendeten Quelle.
- Der Service Worker speichert nur statische UI-Dateien, nicht `/api/`-Antworten.

## Weiterhin geltende Grenzen

Browserdaten sind nicht automatisch verschlüsselt, Persistenz ist nicht garantiert, und Konflikte zwischen Tabs benötigen weiterhin eine explizite Benutzeraktion. Referenzzusammenführung, vollständige Import-/Exportformate, Recherche-/Volltextconnectoren, klinische Workflows, Word und der zentrale Teamserver sind nicht Teil von v0.2.0. Offene v0.17.4-Befunde bleiben offen.
