# Architekturentscheidungen – PWA v0.9.0

## DOI-Auflösung

- `pwa-bootstrap.js` übernimmt `/api/crossref/{doi}` und `/api/openalex/{doi}` im bestehenden Browser-API-Adapter. Der Adapter verwendet für die externen Abrufe den nativen Fetch, sodass die App-interne `/api/`-Behandlung nicht rekursiv ausgelöst wird.
- Beide Zielhosts sind fest kodiert; Nutzereingaben können keinen beliebigen Zielhost vorgeben. Die DOI wird nach dem URL-Decoding gegen das DOI-Format geprüft und erst anschließend in den Providerpfad eingesetzt.
- Crossref-Antworten sind auf 3 MiB, OpenAlex-Antworten auf 4 MiB begrenzt. Der bestehende Upstream-Helper setzt ein Zeitlimit und wandelt HTTP-, Rate-Limit-, Timeout- und JSON-Fehler in explizite API-Fehler um.
- Die Oberfläche stellt Crossref als primäre Quelle dar, ergänzt leere Felder aus OpenAlex und kennzeichnet abweichende Angaben. Die gespeicherte Referenz entsteht ausschließlich nach ausdrücklicher Bestätigung.

## Datenschutz und Grenzen

- An die Metadatenanbieter wird nur die eingegebene DOI übermittelt; private Notizen, Bewertungen, Tags und sonstige Bibliotheksdaten bleiben lokal.
- Es werden keine Provider-Zugangsdaten gespeichert und keine Webseiten gescrapt. Die Anwendung zeigt den Fehler an, falls die Quellen nicht erreichbar sind oder ein Rate-Limit greift.
- Die Quellenabfrage ist keine Bestätigung der Metadatenrichtigkeit oder einer Lizenz. Nutzende prüfen die Vorschau vor dem Speichern.
