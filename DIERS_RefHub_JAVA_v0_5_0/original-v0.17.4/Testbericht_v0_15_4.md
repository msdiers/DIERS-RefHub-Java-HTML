# DIERS RefHub v0.15.4 – Testbericht

**Datum:** 03.12.2026  
**Ausgangsversion:** v0.15.3  
**Status:** Automatische Prüfungen bestanden; Windows-Abnahme noch erforderlich.

## Tatsächlich ausgeführte Prüfungen

| Prüfumfang | Ergebnis |
|---|---|
| `python -m unittest discover -s tests -q` | **203/203 bestanden** |
| Bestehende JavaScript-Skripte (`tests/*.js` aus v0.15.3) | **61/61 bestanden** |
| Neues gezieltes JavaScript-Testskript `test_clinical_fix_0154.js` | **1/1 bestanden** |
| JavaScript insgesamt | **62/62 bestanden** |
| Python-Kompilierung `refhub_local.py`, `refhub_clinical.py` | Bestanden |
| `node --check` der beiden Inline-JavaScript-Blöcke | Bestanden |
| Isolierter Chromium-Browserablauf mit simulierten API-Antworten | **Bestanden:** Textfeld `2` > `1`, Schemaentfernen-Aktion, Modul aus/ein, keine JavaScript-Laufzeitfehler |
| Archiv-/Dateikonsistenz (ZIP) | Bestanden |

### Regressionstests im Detail

- Numerischer Textwert `"2"` wird bei `größer als 1` berücksichtigt; `"0"` nicht; nichtnumerische Inhalte werden ausgeschlossen. Auch Dezimalkomma wird erkannt.
- Standard-Zahlenfelder behalten ihren numerischen Vergleich.
- Aktive Schemata bieten **„Schema entfernen“**; vorhandene Bewertungen erzwingen bei Entfernung weiterhin Archivierung. Archivierte Schemata können in der Verwaltung eingeblendet werden. Die SQLite-Lösch-/Archivierungsregeln sind von früheren Tests mit abgedeckt.
- Eine neue Bibliothek ohne klinische Daten blendet das Modul zunächst aus; vorhandene klinische Daten führen beim Upgrade automatisch zur Anzeige. Ein/Aus-Status bleibt in lokalen UI-Einstellungen erhalten. Das Umschalten ändert keine fachlichen Daten.

### Einschränkungen

- Browserprüfung erfolgte isoliert mit simulierter API; der lokale Dienst und SQLite wurden durch die Python-Tests separat geprüft. Der vollständige Windows-Betrieb ist nicht remote abgenommen.
- Der optionale Modulschalter steuert momentan die Sichtbarkeit im UI; keine separate Installation oder Deinstallation des klinischen Backend-Codes.
- Der Modulschalter wird im lokalen UI-Browserspeicher gesichert (wie die übrigen persönlichen Oberflächeinstellungen), nicht in SQLite. Klinische Daten selbst bleiben in SQLite.
- Ein bereits verwendetes Schema kann aus Gründen der Reproduzierbarkeit nur **archiviert**, nicht mitsamt vorhandenen Bewertungen endgültig gelöscht werden.

## Gezielte Windows-Abnahme

**Vorab:** RefHub schließen, SQLite-Datenbank sichern, ZIP entpacken und `RefHub_starten.bat` starten. Versionsanzeige v0.15.4 prüfen.

1. **Schema entfernen:** Klinische Bewertung → Bewertungsschemata verwalten. Ein neues, unbenutztes Testschema anlegen, danach „Schema entfernen“ und bestätigen. Erwartung: Schema verschwindet. Ein mit Bewertung versehenes Schema lässt sich aus der aktiven Auswahl entfernen (archivieren); über „Archivierte Schemata anzeigen“ ist es samt Definition wieder einsehbar, die Bewertung bleibt erhalten.
2. **Methodische Qualität filtern:** Bei einer bestehenden Bewertung den Wert `2` unter „Methodische Qualität“ belassen. Im Filter explizit das passende Schemafeld wählen, Operator „Größer als“ und Wert `1` eingeben. Erwartung: Die betreffende Bewertung erscheint. Bei Eingabe `2` (striktes `>`) darf sie nicht erscheinen.
3. **Optionaler Bereich:** Einstellungen → „Klinische Bewertung (optional)“ deaktivieren. Erwartung: Hauptnavigationspunkt verschwindet. Nach Neustart weiterhin verborgen; erneut in Einstellungen aktivieren. Erwartung: Bereich, Schemata und vorhandene Bewertungen erscheinen unverändert.

**Zusatzdateien:** Nichts erforderlich. Andere bereits abgenommene Funktionen müssen nicht erneut getestet werden.
