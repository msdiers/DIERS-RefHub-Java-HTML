# Roadmap und verbindliche Installer-Anforderung
Stand 07.12.2026. v0.16.6 eingefroren. v0.17 Multiuser (provisorische Server-/Client-Bereitstellung ab 0.17.1), v0.18 Produktinstallation, v0.19 RC/Gesamtsystemvalidierung, v1.0 Produktfreigabe. Versionsplan ist Vorschlag; nicht zeitlich garantiert.

## INST-WORD-01 – vom Anwender bestätigt
Word-Integration nur bei explizitem Bedarf, standardmäßig abgewählt. Hauptanwendung ohne Word/Pandoc lauffähig. Optionales Word-Add-in nachträglich installierbar und separat entfernbar. Kompatibles Pandoc erkennen; bei Bedarf geprüfte Version automatisiert installieren, bevorzugt offline aus Paket (Lizenz-/Redistributionspflichten prüfen). Keine fremde Pandoc-Installation überschreiben oder entfernen. Word-Verfügbarkeit/Kompatibilität und Architektur prüfen, COM-Registrierung/Abhängigkeiten automatisieren; keine manuelle BAT-Ausführung. Bei Updates Komponentenauswahl und Daten/Stile erhalten; Reparatur und Deinstallation mit Datenbeibehaltung ermöglichen. Kein Zwang zur Word-Installation am Server. Noch nicht implementiert.

## Installer-Planung
Einzelplatz-, Netzwerk-Arbeitsplatz- und Serverinstallation als vorgeschlagene Modi; Serveradresse konfigurierbar, Windows-Dienst, Rechte, Ports/TLS/Firewall gemäß IT, Upgrade-/Rollback-Konzept, keine unbeabsichtigte Änderung produktiver Daten. Separate Client-/Server-Versionierung und Kompatibilität prüfen. Python/Runtime und weitere Abhängigkeiten sauber paketieren, Lizenzen dokumentieren. Installer-Technologie offen.

## Offene UI-Entscheidung
Anwender wurde gefragt, ob dauerhaft Standardbrowser oder eigenständiges Windows-Fenster mit Taskleisten-Icon ohne sichtbare Browseroberfläche gewünscht ist (WebView2 als mögliche Hülle). Keine Antwort/Entscheidung liegt vor. Nicht als beschlossen behandeln. Backend-Arbeit in v0.17 kann unabhängig beginnen; vor finaler Client-Verpackung klären. Der endgültige Installer wird nicht vorgezogen; provisorische Netzwerkbereitstellung dient gezielter Abnahme.
