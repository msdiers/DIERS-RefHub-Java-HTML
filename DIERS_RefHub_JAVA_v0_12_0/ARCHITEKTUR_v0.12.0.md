# Architekturentscheidungen – DIERS RefHub PWA v0.12.0

## Dynamische Referenzkriterien in Exportprofilen

Beim Rendern der Bibliothek hält `rhFilteredLibrary()` neben der aktuellen Treffer-ID-Liste auch einen serialisierbaren Kontext fest: Ansichtsart und Gruppen-ID/-name, Suchbegriff, Tag, Lesestatus sowie Eigenfeldfilter. Ein Profil mit Umfang „Aktuelle Treffer/Ansicht“ speichert diesen Kontext, nicht die damalige Liste von IDs.

`rhProfileViewIncludes()` wertet die gespeicherten Kriterien beim Profil-Export für jeden aktuellen Datensatz erneut aus. So werden neue oder entfernte Gruppenzugehörigkeiten berücksichtigt. Smart- und Combination Groups werden über ihre IDs gegen die aktuelle Definition geprüft; fehlt eine gespeicherte Gruppe, liefert das Profil keine Treffer statt auf die Bibliothek auszuweichen. Die vorhandenen Einzelgruppenprofile und das Feld-/Sortierformat bleiben unverändert.

## Grenzen

Browser-E2E deckt die Suche, einen manuellen Gruppenfilter und eine zwischen Speicherung und Ausführung geänderte Gruppenmitgliedschaft ab. Smart-/Combination-Profile und alle Ausgabeformate sind nicht vollständig in der Zielumgebung abgenommen. Die übrigen offenen Anforderungen und Freigabegrenzen bleiben außerhalb von v0.12.0.
