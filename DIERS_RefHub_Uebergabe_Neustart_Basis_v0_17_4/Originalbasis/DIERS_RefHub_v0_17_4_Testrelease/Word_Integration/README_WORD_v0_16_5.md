# DIERS RefHub v0.16.5 – UX-Abschlusskandidat

Basis: v0.16.4, funktional abgenommen (Metadatenaktualisierung und Regression bestanden; zwei UX-Punkte offen). Keine Änderung am SQLite-Schema oder an der CSL-Engine.

## Installation/Update
1. Word und RefHub vollständig schließen; bei geschlossenem Dienst Bibliothek sichern. Vollständiges ZIP in einen neuen Ordner entpacken.
2. Pandoc 3.x oder neuer lokal verfügbar halten (bereits für die vorherigen Versionen installiert). Kein erneuter Download erforderlich. Der Word-Installer prüft jetzt `REFHUB_PANDOC` bzw. PATH und die Version, bevor er kompiliert/registriert. Falls erforderlich: https://pandoc.org/installing.html. Nicht im ZIP enthalten. Python 3 bleibt Voraussetzung für RefHub; kein Office nötig für die normalen Bibliotheksfunktionen.
3. `Word_Integration/Word_Addin_installieren.bat` ausführen. Der Windows-.NET-Framework-Compiler erzeugt die DLL, prüft den Aufbau der Ribbon-XML und die Erzeugung der OLE-Bildobjekte und registriert das Add-in erst danach pro Nutzer für beide verfügbaren Registry-Ansichten. Keine Administratorrechte oder Trust-Center-Änderungen vorgesehen. Alte DLL bleibt vorhanden, wird aber nicht automatisch als Rückfall registriert. Keine Garantie einer transaktionalen Registry-Änderung. Bei Fehler nicht mit einer teilweise installierten Version produktiv arbeiten.
4. RefHub v0.16.5 und Word starten, Test mit einer Kopie eines DOCX-Dokuments. Add-in und Dienst müssen dieselbe Version haben.
5. Deinstallation: Word schließen, `Word_Addin_entfernen.bat` ausführen; Dokumente/Bibliothek bleiben unverändert. Rückkehr: alte vollständige Release-Version samt Add-in erneut installieren/starten. Keine Datenbankmigration nötig, Sicherung vor Versionswechsel empfohlen.

## Bedienung
- Eigene 32-Pixel-Piktogramme werden im Add-in aus Zeichenprimitiven erzeugt und über die .NET-Framework-OLE-Bildschnittstelle bereitgestellt; keine imageMso-Abhängigkeit. Vier große Aktionsbuttons, eine Trennung zwischen den Aktionen und eine eigene Gruppe für Automatik. Die tatsächliche Breite und Skalierung bestimmt Word.
- Automatik wie zuvor: sichtbarer Zustand, kein Bestätigungs-Popup, dokumentbezogene Anzeige. Zusätzlich farbiger Schalter im Piktogramm.
- Zitierstil: zweispaltiger Dialog, Segoe UI, DIERS-Blau, durchsuchbare Liste, automatische Vorschau bei Öffnen und bei Stilwechsel. Kurze Entprellung, Hintergrund-API-Aufruf, Anzeige nur der aktuellen Auswahl, keine Word-Schreiboperation vor Übernahme. Bei fehlenden Zitaten erscheint ein Hinweis. Zitationsgruppen und Literaturangaben haben in der Vorschau zusätzliche Leerzeilen; das echte CSL-Dokumentlayout bleibt unverändert. 
- Benutzerdefinierte CSL-Dateien wie bisher unter `Word_Integration/styles` ablegen. Metadaten nach Änderungen manuell aktualisieren. RefHub und Pandoc müssen für Neuberechnungen lokal laufen.

## Restrisiken und bewusst nicht als erledigt gewertete Punkte
- Kein Windows-/Word-/C#-Build dieser Version in der Entwicklungsumgebung. Statische XML-Tests sind kein Beleg für die Anzeige der eigenen Piktogramme oder COM-Callback-Bindung. Windows-Abnahme erforderlich.
- Dokumentübergreifendes Kopieren dynamischer Zitationen ist nicht freigegeben: Gruppenvariablen können beim Kopieren fehlen, einzelne alte Marker haben keine eigene Bibliothekskennung. Zitate im Zieldokument neu über RefHub einfügen. Kopieren im selben Dokument ist in v0.16.3 abgenommen. Keine Offline-Snapshots oder selbständigen Bibliothekswechsel in Dokumenten.
- Die Vorschau arbeitet asynchron; andere lokale API-Aufrufe bleiben synchron und können Word bis zum Timeout blockieren. Automatik überwacht nicht RefHub-Metadaten oder Speichern/Schließen. Vor Abgabe nach Metadatenänderungen manuell aktualisieren. Keine Garantie atomarer COM-Schreiboperationen; bei Fehler die Automatik deaktivieren, RefHub-Schritt rückgängig machen, nicht speichern und Sicherung verwenden. Keine kryptografische lokale Dienstauthentifizierung. Kein integrierter universeller EXE-Installer; Windows-Add-in per lokalem Skript. Diese Grenzen wurden nicht durch kosmetische Änderungen gelöst.
- Keine Unterstützung sämtlicher CSL-Stile/Referenztypen als nachgewiesene Publikationskonformität; vier integrierte Stile und exemplarische Typen automatisiert getestet, weitere Journal-Stile individuell validieren. Word-Versionen außer der vom Nutzer getesteten sind nicht praktisch abgenommen.

## Letzte Windows-/Word-Abnahme (Testkopie)
1. Update installieren. Alle fünf Piktogramme sichtbar, vier Aktionsbuttons mit mehr Abstand und Automatik in eigener Gruppe. Automatik ein/aus: Beschriftung, gedrückter Zustand und Piktogramm ändern sich, ohne Popup. Prüfen, ob das Layout ausreichend großzügig erscheint.
2. Zitierstildialog öffnen: Vorschau des aktuellen Stils lädt selbständig. Mehrere Stile nacheinander (auch schnell) auswählen; Vorschau folgt der letzten Auswahl. Zitationen und Bibliografie sind durch Überschriften und Abstände getrennt. Suche ohne Treffer deaktiviert Übernahme. Abbrechen verändert das Dokument nicht. Nature übernehmen und zurück zu APA 7 wechseln. Keine erneute allgemeine Funktionsabnahme erforderlich.

Nichts an Dateien oder Daten vom Nutzer erforderlich. Einfrieren erst nach erfolgreicher UX-Abnahme und Akzeptanz der dokumentierten Restrisiken.
