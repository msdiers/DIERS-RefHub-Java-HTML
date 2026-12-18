# Word-Integration v0.16.0 – Windows-Desktop-Prototyp

**Status: funktionaler Integrationskandidat, noch kein installierbares Office-Add-in.** Die technische Wirksamkeit des PowerShell-COM-Skripts in echtem Word ist bis zur Windows-Abnahme **nicht nachgewiesen**. Es enthält keine automatischen Word-Ereignishandler und keinen echten CSL-Prozessor. Die beiden Formate sind ausdrücklich *Voransichten*, nicht APA 7 oder Vancouver. Nicht für publikationsreife Zitationen verwenden.

## Voraussetzung
- Windows, Microsoft Word **Desktop**, Windows PowerShell 5.1 mit `Out-GridView` (PowerShell ISE-/Windows-PowerShell-Komponente), Python-RefHub-Server aus dieser ZIP gestartet. Nicht Word Online.
- RefHub-Datenbank regulär über `RefHub_starten.bat` öffnen, kein Export/Import der privaten Bibliothek nötig.
- Microsoft Word und das Dokument öffnen, **Cursorposition setzen**, dann die passende BAT-Datei im Ordner `Word_Integration` öffnen.

## Workflow
1. `Word_Zitat_einfuegen.bat`: Suche in Bibliothek, Auswahlfenster, Zitation als Word-Content-Control einfügen, Bibliografie aktualisieren.
2. Beliebig weitere Zitationen einfügen; mehrfaches Zitieren derselben Referenz ist erlaubt.
3. `Word_Literatur_aktualisieren.bat`: nach Löschen von Zitaten, Änderung von Referenzen oder erneutem Öffnen aktualisieren.
4. `Word_Zitierstil_wechseln.bat`: Voransicht Autor-Jahr ↔ numerisch, Dokument danach speichern.

Content Controls werden als `RH:C:<Referenz-ID>` und `RH:BIB` markiert. Der gewählte Voransichtsstil steht als Dokumentvariable `RefHubCitationStyle`. Fehlt eine Referenz, bricht der Server die Aktualisierung ab, ohne bekannte Referenzen zu entfernen. Die persönliche SQLite-Datenbank wird durch diese Schnittstellen **nur gelesen**. Kopierte Dokumente bleiben markiert, benötigen zur Aktualisierung aber Zugang zur ursprünglichen Bibliothek.

## Bekannte Einschränkungen und Sicherheitsgrenzen
- **Kein autonomes Update bei jedem Bearbeiten oder Dokumentöffnen**: nur explizites Aktualisieren. Ein Word-Ribbon-Add-in ist noch nicht implementiert.
- Keine echte CSL-Auswertung, keine Journalstile, keine gesicherte Autor-Jahr-Disambiguierung, keine Mehrfachzitate innerhalb eines einzigen Feldes. Voransichtsformatierung kann von APA/Vancouver abweichen.
- Verhalten von Word-COM, Content-Control-Formatierung, sehr langen Referenz-IDs, duplizierten Bibliografiefeldern und Löschen/Kopieren nur teilweise automatisiert prüfbar; braucht gezielte Windows-Tests.
- Content Controls werden **nicht** gegen Löschen gesperrt. Ist ein Zitatfeld entfernt, entfernt die nächste Aktualisierung die betreffende Quelle, sofern sie sonst nirgendwo mehr zitiert ist. Die Bibliografie wird bei **null** Quellen geleert, ein vorhandener leeres Bibliografiefeld bleibt stehen.
- Unverschlüsselte HTTP-Verbindung ausschließlich an `127.0.0.1`, kein externer Bibliotheksdienst. RefHub-Portfallback 8850–8854.
- `-ExecutionPolicy Bypass` gilt nur für die gestartete PowerShell-Instanz; unter Unternehmensrichtlinien können Scripts grundsätzlich blockiert sein.

## Notwendige erste Windows-/Word-Abnahme
1. RefHub aus der ZIP starten, Word-Dokument öffnen, Cursor positionieren, Zitation A einfügen; B und nochmals A einfügen.
2. Dokument speichern, schließen, erneut öffnen; aktualisieren und Marker prüfen.
3. Zitation A (beide Vorkommen) löschen, aktualisieren: nur B in der Bibliografie.
4. Stilvoransichten wechseln; In-Text-Anzeige und Bibliografie prüfen; anschließend wieder Autor-Jahr einstellen.
5. Fehlende Referenz in Dokument absichtlich testen **nur in einer Dokumentkopie**; keine stillschweigende Löschung.
6. Zusätzlich überprüfbar: klassische DOTX-Ausgabe und klinische Bewertung unverändert vorhanden.

**Benötigte Zusatzdateien:** Nichts erforderlich. Für eine realistische Abnahme ist eine bestehende lokale Bibliothek mit zwei oder mehr Referenzen sinnvoll.
