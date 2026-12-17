# DIERS RefHub JAVA / PWA v0.3.0

v0.3.0 is a separate working copy of v0.2.0. The v0.2.0/v0.1.0 branches and original release are unchanged. The application preserves the original v0.16.6 HTML/CSS and interaction model.

## v0.3.0 scope

- Local, revision-checked import commits for RIS, EndNote Tagged, PubMed-NBIB, BibTeX and CSL-JSON.
- Preview and DOI/PMID/title duplicate checks; ambiguous matches are not silently merged.
- CSV/TSV/RIS/BibTeX/CSL-JSON export and full local browser backups with verified PDF attachments.
- CSL-JSON portability without exporting local RefHub IDs. BibTeX import does not claim external metadata enrichment unavailable in this PWA.

The original UI parser and backup limits still apply. CSV/TSV are basic bibliographic extracts; use CSL-JSON for supported extended record fields or a browser backup for local settings, workspaces and PDFs.

This remains an incomplete development release. DOCX/PDF document generation, export templates/targets, reference merge, research/full-text connectors, clinical workflows, Word integration and the central team server are not implemented. See [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) for each requirement's status.

## Architecture

- `index.html` is generated from `original-v0.17.4/DIERS_RefHub_v0_16_6.html` by `build_pwa.py`.
- `pwa-bootstrap.js` provides local API-compatible routes backed by IndexedDB.
- `assets/pwa-imports.js` commits imported batches against the IndexedDB revision.
- `service-worker.js` caches the static app shell and import module, not API responses.
- Normal PWA use has no local Python backend. The Python server below is only a static development server.

## Files and reports

- [STARTANLEITUNG.md](./STARTANLEITUNG.md) – development start and migration
- [AENDERUNGSLISTE_v0.3.0.md](./AENDERUNGSLISTE_v0.3.0.md) – changes and scope
- [ARCHITEKTUR_v0.3.0.md](./ARCHITEKTUR_v0.3.0.md) – design and constraints
- [TESTBERICHT_v0.3.0.md](./TESTBERICHT_v0.3.0.md) – v0.3.0 tests and limitations
- [TESTBERICHT_v0.2.0.md](./TESTBERICHT_v0.2.0.md) – preserved prior-release evidence
- [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) – 71 requirements, code paths and evidence
- [SHA256_MANIFEST.txt](./SHA256_MANIFEST.txt) – release file hashes (excludes itself)

## Quick start

For development with Python 3.11:

```powershell
Set-Location -LiteralPath 'C:\Pfad\zu\DIERS_RefHub_JAVA_v0_3_0'
py -3.11 -m http.server 8768 --bind 127.0.0.1
```

Open `http://127.0.0.1:8768/` in the browser. The static server does not provide a local RefHub backend. For workplace use, deploy the static files behind an internal HTTPS origin.
