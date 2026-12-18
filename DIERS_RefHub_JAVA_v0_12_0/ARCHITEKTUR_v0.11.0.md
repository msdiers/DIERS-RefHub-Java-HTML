# Architekturentscheidungen – DIERS RefHub PWA v0.11.0

## Gefilterte Bibliotheksansicht für Exporte

Der bestehende Filterpfad `rhFilteredLibrary()` bleibt die Quelle für die angezeigte Referenzmenge. Beim Öffnen des Export Studios werden die IDs dieser Menge in `rhExportViewRefs` abgelegt. `selectedExportRefs()` löst diese IDs gegen den aktuellen Bibliotheksbestand auf; Vorschau und Export verwenden damit denselben Referenzumfang, ohne einen zweiten Filter zu implementieren.

Die Auswahl ist eine Momentaufnahme der IDs beim Öffnen des Studios. Änderungen an vorhandenen Referenzfeldern aktualisieren weiterhin die zugrunde liegenden Datensätze, während ein erneutes Öffnen des Studios die aktuelle Filteransicht neu aufnimmt. Eine leere Momentaufnahme wird ausdrücklich nicht als „gesamte Bibliothek“ interpretiert. Die vorhandenen Umfänge für die gesamte Bibliothek und manuelle Checkbox-Auswahl bleiben getrennt.

## Grenzen

Browser-E2E deckt Suchtreffer, eine manuelle Gruppenansicht und den leeren Trefferfall ab. Smart- und Combination-Views verwenden denselben zentralen Filterpfad, sind aber nicht separat end-to-end abgenommen. Die übrigen offenen Anforderungen und Freigabegrenzen bleiben außerhalb von v0.11.0.
