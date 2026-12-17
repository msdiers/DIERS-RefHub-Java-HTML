# DIERS RefHub v0.16.4 – Änderungsliste

- Basis v0.16.3 funktional abgenommen (4/4 Nutzerprüfpunkte am 07.12.2026).
- Ribbon: native imageMso-Bezeichner für alle fünf Bedienelemente, gleiche Größe; Automatik rechts als echter Toggle mit getPressed/getLabel/getEnabled und Ribbon-Invalidierung. Beschriftung zeigt gespeicherte Einstellung des aktiven Dokuments; kein Erfolgspopup. Anzeige/Icons in Word noch nicht geprüft.
- Stilwahl: durchsuchbare Liste mit aktiver Vorauswahl, Abbrechen/Übernehmen, echte dokumentbezogene CSL-Textformat-Vorschau auf Knopfdruck, keine Dokumentänderung durch Vorschau. Ohne Zitate kein Beispielrendering; keine vollständige Word-Layout-Vorschau.
- Add-in-Installer: lokale Pandoc-Prüfung vor Build/Registrierung, erweitertes Ribbon-Struktur-Smoke-Test-Gate, neue DLL-Version, vorhandene COM-ID/ProgID beibehalten. Kein gebündeltes Pandoc und kein EXE-Installer. Uninstall/Rückkehr dokumentiert.
- Versionsnummern und Versionsprüfungen konsolidiert; keine Schemaänderung. Statische Exportvorlage unverändert.
- Vier neue Abschlusstests, u.a. echte CSL-Metadatenaktualisierung und Wiedereinfügen. Bisherige Python-/JS-Tests weiterhin enthalten.
- Grenzen: dokumentübergreifende Zitatkopien nicht freigegeben, kein Offline-Rendering bei beendetem Dienst, synchrones Rendering, keine atomare COM-Rollback-Garantie, Metadatenänderungen manuell aktualisieren. Keine neuen Aussagen über bislang nicht geprüfte Word-Versionen. Siehe Abschlussabgleich.
