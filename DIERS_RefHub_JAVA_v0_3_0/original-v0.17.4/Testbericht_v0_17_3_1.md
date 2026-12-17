# DIERS RefHub v0.17.3.1 – Testbericht

## Tatsächlich ausgeführt
Linux, Python unittest discover je Modul, Node.js, acht parallele Modulprozesse, Timeout 60 Sekunden je Modul. Vollständiges Protokoll Regression_v0_17_3_1.json.

| Bereich | Ergebnis |
|---|---|
| Python-Testmodule | 61/61 |
| Python-Einzeltests | 285/285 |
| JavaScript-Skripte | 68/68 |
| Fehler, Timeouts, übersprungene Tests | 0 |
| Separater GUI-Test unter Xvfb | 5/5 Szenarien |

GUI_v0_17_3_1.log dokumentiert die tatsächlichen GUI-/HTTP-Tests. Dialogantworten wurden programmatisch eingespeist, kein physischer Windows-Test.
1. Bearbeitung über Dropdown und direkten Button.
2. Veraltete Revision löst automatisch Konfliktdialog mit beiden Titeln aus; Serverversion behalten; Konfliktzähler zurückgesetzt.
3. Echtes ttk-Popdown geöffnet; alter Aufruf root.grab_current() reproduziert exakt KeyError('popdown'); neuer Tcl-Aufruf erkennt Grab. Menü bleibt über Heartbeat-Intervall geöffnet. Server gestoppt; nach Menüschließung wird Offline-Zustand erkannt.
4. Offline-Bearbeitung, tatsächlicher Serverneustart, automatische Synchronisation.
5. Bestätigte Löschung.

Der bestehende Python-Test test_team_0173 prüft zusätzlich Offline-Neuanmeldung und persistente Warteschlange nach Neustart, beide Konfliktstrategien, Retry, Rechteentzug und Migration. Native Windows-Interaktion, insbesondere der exakte Windows-Fokuswechsel und Offline-Neustart, bleiben manuell abzunehmen. Keine physische Netzwerkabnahme; keine produktive Freigabe. Die frühere GUI-Prüfung gui_team_0173.py wird durch gui_team_01731.py ersetzt (alter Einstieg delegiert an neuen Test).
