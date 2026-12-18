# DIERS RefHub v0.15.7 – Testbericht

## Umfang
Projektbezogene Auswertungsübersicht, deskriptive Kennzahlen, HTML- und CSV-Berichte, Erkennung nachträglich veränderter Bewertungsgruppen, read-only SQLite-/HTTP-API.

## Automatische Prüfungen

| Prüfung | Ergebnis |
|---|---|
| Python-Gesamtregression (`python -m unittest discover -s tests -q`) | **211/211 bestanden** |
| JavaScript-Regressionsskripte (`tests/*.js`) | **65/65 bestanden** |
| Neue Berichtstests (in Python-Gesamtzahl enthalten) | **3/3 bestanden** |
| Projekttrennung, Mehrfachbewertungen, offene/dokumentierte Konsensentscheidungen | **Bestanden** |
| Markierung geänderter Bewertungs-IDs nach Konsens | **Bestanden** |
| HTTP-GET Bericht, ungültige Projekt-ID, fremder Origin | **Bestanden** |
| Isolierter JavaScript-Dialog, HTML-/CSV-Export, HTML-Escaping | **Bestanden** |
| Python-/JavaScript-Syntaxprüfung | **Bestanden** |

Die HTML-/CSV-Bedienung wurde mit simulierten API-Antworten geprüft. Die lokale API wurde getrennt mit einer echten Test-SQLite-Datenbank über HTTP getestet. Eine vollständige End-to-End-Abnahme auf Windows ist noch offen.

## Datenmigration und Integrität
Keine neuen Tabellen oder Spalten. Keine Datenbankmigration (Schema 7). Die neue API führt ausschließlich SELECT-Abfragen aus. Die Tests verwenden isolierte SQLite-Testbibliotheken; projektübergreifende Vermischung wird geprüft.

## Grenzen
- Kennzahlen und Abweichungen sind rein deskriptiv, keine automatische Evidenzbewertung.
- Die neue Projektauswertung bezieht sich auf den Projektfilter; andere aktive Bewertungsfilter werden im Projektbericht nicht berücksichtigt.
- Die Kennzeichnung „Erneut prüfen“ erkennt hinzugekommene/entfernte Bewertungen anhand der IDs, nicht Änderungen der Feldwerte bestehender Bewertungen.
- Die lokale Browserdarstellung mit dem echten Dienst auf Windows wurde nicht in dieser Umgebung vollständig geprüft.

## Gebündelte Windows-Abnahme

1. **Projektübersicht:** Unter „Klinische Bewertung“ ein vorhandenes Projekt mit mindestens zwei Bewertungen auswählen. „Projektübersicht und Bericht“ öffnen. Publikationen, Einzelbewertungen und Bewerterzahlen mit den vorhandenen Einträgen abgleichen.
2. **Projektgrenzen und Konsens:** Das Projekt wechseln. Es dürfen keine Bewertungen oder Konsense des anderen Projekts erscheinen. Bei mindestens zwei unabhängigen Bewertern muss eine offene bzw. dokumentierte Konsensentscheidung korrekt gezählt werden.
3. **Berichtsexport:** HTML und CSV herunterladen. HTML öffnen und die Druckvorschau prüfen. Insbesondere Titel, Bewerternamen, methodische Qualität, Begründungen und Referenzzuordnung vergleichen. CSV in Excel öffnen; Spalten müssen getrennt sein.
4. **Konsensaktualität (optional, aber empfohlen):** Nach einer dokumentierten Konsensentscheidung eine dritte Bewertung derselben Referenz, desselben Schemas und desselben Projekts hinzufügen. Die Projektübersicht muss „Erneut prüfen“ anzeigen.

**Zusatzdateien:** Nichts erforderlich. **Vor Upgrade:** SQLite-Bibliothek bei beendeter Anwendung sichern.

## Versionsstatus
Version **0.15.7**, 8. von maximal 10 geplanten Iterationen für Milestone 0.15. Automatische Tests bestanden; Windows-Abnahme ausstehend.
