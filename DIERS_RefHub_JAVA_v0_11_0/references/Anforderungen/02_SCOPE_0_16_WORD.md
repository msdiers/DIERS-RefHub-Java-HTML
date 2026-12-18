# v0.16 – Arbeitsauftrag und Abnahmekriterien: dynamische Word-Zitationen

**Status:** Arbeitsrahmen aus den ausdrücklich im Projekt vereinbarten Anforderungen. **Kein neues formal freigegebenes Lastenheft.** Original v1.0 vom 18.11.2026 nennt Word-Live-Add-in als spätere Option; die Projektpriorität wurde am 27.11.2026 geändert und vor den Teamserver gesetzt.

## Verpflichtender Nutzen
1. In Microsoft Word eine Quelle aus DIERS RefHub suchen und an der Cursorposition **dynamisch zitieren**.
2. Zitationen bei Bearbeitung/Word-Neustart wiedererkennen und aus RefHub aktualisieren; keine ausschließlich statischen Schnipsel.
3. Literaturverzeichnis aus **nur im Dokument zitierten** Quellen automatisch aufbauen und pflegen; Entfernen einer Zitation und Wiedereinfügen testen.
4. Zitierstil zentral wählen und ändern; die Darstellung von In-Text-Zitaten und Literaturverzeichnis danach konsistent aktualisieren. Spätere Journalvorgaben müssen unterstützt werden. Formatregeln je Referenztyp beachten.
5. Bestehende RefHub SQLite-Bibliothek als Quelle nutzen, neue Zitationen ohne bibliografische Dubletten oder stillschweigende Änderungen an Quellen erzeugen.
6. Offline-/lokale Nutzung berücksichtigen. Keine Freigabe privater Bibliotheksdaten an fremde externe Server ohne ausdrückliche Entscheidung.
7. Optionales Word-Add-in: bestehender Bibliotheks-/Export-/Clinical-Code bleibt funktionsfähig, auch wenn Word/Office nicht installiert ist.

## Vor Implementierung verbindlich klären und technisch beweisen
- Welche Word-Technologie unter realer Windows-Desktop-Word-Version zuverlässig funktioniert? Mögliche Kandidaten: Office.js vs. Windows-spezifisches Add-in. Feature-/Deployment-/Offline-Fähigkeit **durch technischen POC beweisen**, nicht voraussetzen.
- Wie identifizieren Content Controls oder vergleichbare persistente Dokumentmarker einzelne Zitationen? Formatierung, Entfernen, Duplizieren, Kopieren in anderes Dokument und rückwirkende Bibliografieupdates testen.
- Zitierstile: Echte CSL-Unterstützung mit geeigneter Engine, nicht nur APA-Musterformatter. Lizenz, Integration und Datenmodell dokumentieren. Journal-spezifische `.csl`-Dateien, Lokalisierung, Disambiguierung, mehrfach zitierte Autoren/Jahre, nummerierte und Autor-Jahr-Stile als Testfälle.
- Zuordnung Word-Dokument ↔ RefHub-Bibliothek: stabile interne IDs und dokumentierte Behandlung fehlender/gelöschter Datensätze, offline geteilten Dokumenten, Konflikten.
- Architektur möglichst robust und lokal: nur loopback/local host oder geeignete lokale IPC; sichere Origins, keine unbeabsichtigten externen Datenzugriffe. Existierende API absichern.
- Add-in-Paket, Installation, Manifest/Registrierung, Updates und Deinstallation nachvollziehbar und unter Windows testbar machen.

## Empfohlene integrierte v0.16-Releases (nicht als Mini-Iterationen verstehen)
- **Erster großer Entwicklungsschritt:** technisch validiertes Word-Add-in/Proof-of-Concept **mit lauffähiger Einfüge- und Aktualisierungsfunktion**, echten Endpoints, grundlegender Bibliografie und stabilem Testprojekt. Kein Mock-up als einzige Lieferung.
- **Zweiter Schritt:** CSL-Stile, Formatwechsel, Edge Cases (Mehrfachzitation, Umstellungen, Referenz-ID/Offline, Word-Neustart), Integrations-/Regressionstests.
- **Abschluss:** Windows-Word-Abnahme mit realem Dokument, Installer-/Deployment-Anleitung für die Add-in-Komponente, Releasepaket, Testbericht, Änderungsliste, dokumentierte Restrisiken.

## Manuelle Word-Abnahme – Mindestmatrix
1. Insert Citation: Referenz A wählen, Zitation einfügen; Referenz B ergänzen; gleiche Referenz mehrfach zitieren.
2. Bibliografie aktualisieren: nur A/B gelistet, korrekte Sortierung/Nummerierung. Zitat A entfernen -> nach Update nur B.
3. Zitierstilwechsel: Autor-Jahr ↔ numerisch anhand **echter CSL-Stile**; alle In-Text-Zitate und Literaturverzeichnis konsistent.
4. Word schließen/öffnen: Persistenz der Zitationen und Updatefähigkeit.
5. Veränderte bibliografische Quelldaten in RefHub -> nachvollziehbare Aktualisierung in Word.
6. Missing reference/Offline: verständliche Fehlerwarnung, kein stilles Löschen fremder Dokumentinhalte.
7. Vorhandener statischer DOTX-Export und Clinical Evaluation zeigen keine Regression.

**Akzeptanzregel:** Manuell unter Windows/Word geprüfte Punkte nur als „bestanden“ melden, wenn der Anwender sie bestätigt. Automatische Tests und echte GUI-Tests getrennt protokollieren.
