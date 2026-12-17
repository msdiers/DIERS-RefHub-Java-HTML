# DIERS RefHub JAVA / PWA v0.2.0

v0.2.0 is a separate working copy based on the verified v0.1.0 package. The v0.1.0 directory and ZIP remain unchanged. The application keeps the original v0.16.6 HTML/CSS and interaction model; no temporary test UI was introduced.

## v0.2.0 scope

- Smart Groups and Combination Groups can be created, edited and deleted through the local IndexedDB adapter.
- Group definitions receive server-style validation in the browser: supported rule fields/operators, bounded rule/source counts, unique names, existing source groups and dependency-safe deletion.
- Editing an existing group updates its existing ID instead of attempting a conflicting duplicate create.
- Manual, Smart and Combination Group names are unique case-insensitively across the private library. Manual group changes cannot silently invalidate Combination Group sources.
- The v0.1.0 local PWA shell, private persistence, backups, migration converter and source-based parity tracking remain included.

This is still an incomplete development release, not a feature-parity or production approval. Reference merge, RIS/BibTeX/CSL/NBIB import, full-text and research connectors, clinical workflows, Word integration and the central team server remain out of scope for this increment. Their status is visible in [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv).

## Architecture

- `index.html` is generated from `original-v0.17.4/DIERS_RefHub_v0_16_6.html` by `build_pwa.py`.
- `pwa-bootstrap.js` supplies local API-compatible routes and stores private data in IndexedDB.
- `service-worker.js` caches the static app shell, not API responses.
- Normal PWA use does not run a local Python backend. The Python HTTP server in [STARTANLEITUNG.md](./STARTANLEITUNG.md) is only a static development server.

## Files

- [STARTANLEITUNG.md](./STARTANLEITUNG.md) – development start and migration
- [AENDERUNGSLISTE_v0.2.0.md](./AENDERUNGSLISTE_v0.2.0.md) – changes and scope
- [ARCHITEKTUR_v0.2.0.md](./ARCHITEKTUR_v0.2.0.md) – architecture and constraints
- [TESTBERICHT_v0.2.0.md](./TESTBERICHT_v0.2.0.md) – executed tests and limitations
- [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) – 71 requirements and code paths
- [references/](./references) – copied requirements and acceptance documents
- [SHA256_MANIFEST.txt](./SHA256_MANIFEST.txt) – package file hashes, excluding itself and the ZIP hash

## Quick start

For development with Python 3.11:

```powershell
Set-Location -LiteralPath 'C:\Pfad\zu\DIERS_RefHub_JAVA_v0_2_0'
py -3.11 -m http.server 8766 --bind 127.0.0.1
```

Open `http://127.0.0.1:8766/` in the browser. The static server does not provide a local RefHub backend. For workplace use, deploy the static files behind an internal HTTPS origin.
