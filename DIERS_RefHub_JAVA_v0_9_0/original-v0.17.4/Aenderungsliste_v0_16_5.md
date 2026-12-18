# DIERS RefHub v0.16.5 – Änderungsliste

Basis: v0.16.4, funktionale Windows-Abnahme bestätigt; Piktogramme und Stil-Dialog zur Nachbesserung. Keine neue Funktionsanforderung, SQLite-Schema 7 unverändert.

- Ribbon: eigene im C#-Code gezeichnete 32×32-Pixel-Symbole, über AxHost.GetIPictureDispFromPicture in OLE-Bildobjekte konvertiert; explizites getImage/showImage, keine imageMso-Abhängigkeit. Automatikzustand zusätzlich im Piktogramm. Kein externes Bildmaterial.
- Layout: vier große Aktionsbuttons, Trennelement, eigene Gruppe für Automatik. Word bestimmt die tatsächlichen Abstände, Skalierung und Breite.
- Stil-Dialog: zweispaltig, Segoe UI, DIERS-Blau, helle Auswahlzeilen, größere Abstände; Suche und Status. Automatische Vorschau beim Öffnen, Auswählen und Filtern; kein Vorschau-Button. Entprellung (220 ms), Hintergrund-HTTP-Aufruf ohne Word-COM-Zugriff, Generationsprüfung für veraltete Antworten. Bei schnellem Wechsel wird der letzte Stil nach Abschluss einer laufenden Anfrage berechnet. Keine Abhängigkeit von externen Webdiensten.
- Vorschau: getrennte Abschnittsüberschriften, Leerzeilen zwischen Einträgen, bisherige Textformatierung beibehalten. Abstände dienen nur der Vorschau, nicht der Word-Ausgabe.
- Installer: prüft explizite Ribbon-Bildcallbacks und Erzeugung der fünf OLE-Bilder sowie des aktiven Schalters vor Registry-Schreibzugriffen. Der Installer wurde nicht unter Windows ausgeführt.
- Versionskennungen, Dokumentation und Strukturtests angepasst. CSL-Engine, Export, klinische Bewertung und Word-Schreiblogik unverändert.

Offen: tatsächlicher C#-Build, COM-Callback-Bindung, Icons/Skalierung, Windows-Dialogdarstellung und asynchrones UI-Verhalten. Bekannte funktionale Grenzen von v0.16.4 gelten weiterhin (siehe README_WORD_v0_16_5.md und Abschlussabgleich v0.16.4).
