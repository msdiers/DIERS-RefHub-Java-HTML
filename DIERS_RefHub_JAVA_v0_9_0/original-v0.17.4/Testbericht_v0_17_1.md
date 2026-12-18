# DIERS RefHub v0.17.1 – Testbericht
Ausgeführt in Linux, Python und Node, modulweise Regression.
- Python: 59/59 Testmodule erfolgreich, keine Fehler/Timeouts.
- JavaScript: 68/68 Testskripte erfolgreich, keine Fehler/Timeouts.
- Teamtests: 9/9 (5 bestehende, 4 neue). Authentifizierte Identität, zwei getrennte Konten und Sammlungen, verbotener Direktzugriff, falscher Token, HTTPS-Pflicht außerhalb Loopback, TLS mit vertrauenswürdigem Zertifikat, Ablehnung nicht vertrauenswürdiger CA und falscher IP, nicht erreichbarer Server. Bestehende Tests: Migration, private DB unverändert, Revisionen, Parallelzugriff, Persistenz.
- Python-Syntaxprüfung der neuen Module bestanden. Synthetisches Setup und Ablehnung einer vorhandenen DB geprüft.
- GUI: lediglich Start-Smoke-Test unter virtuellem Linux-Display; keine automatisierte Interaktionsabnahme.
- Nicht ausgeführt: echte Windows-Batch-/GUI-Abnahme, zwei physische Rechner, Firewall/IT-Zertifikat, Word-COM unter Windows. Keine produktive Netzfreigabe. Kein gemeinsames Schreiben über die Client-Oberfläche oder Offline-Synchronisation implementiert; daher nicht abgenommen.
- Vollständige modulweise Regression im beigefügten Regression_v0_17_1.json (jeweils letzter Ausgabeabschnitt).
