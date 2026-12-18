# DIERS RefHub JAVA / PWA v0.4.0

v0.4.0 is a separate working copy of v0.3.0. Earlier versions and the original release remain unchanged. The application preserves the original v0.16.6 HTML/CSS and interaction model.

## v0.4.0 scope

- Research Hub queries PubMed, Europe PMC and OpenAlex through their official public APIs, normalizes results for the existing import flow, and stores reproducible search history locally.
- Google Scholar and ResearchGate remain browser-based; RefHub does not scrape them.
- Full Text Finder discovers DOI-based leads from OpenAlex and Crossref. Links and any available version/license hints are not proof of access rights. PDFs are attached only when selected by the user; automatic PDF downloads and identity verification are not ported.
- Clinical Evaluation now stores typed schemas, independent manual assessments, projects, consensus decisions/history, deletion audit records and descriptive reports in IndexedDB. Evidence grades are never inferred from bibliographic data.
- Browser backups include clinical assessment data as well as the library, workspace, preferences and PDF attachments.

This is an incomplete development release, not a parity or production release. Clinical sharing/team ACLs, failure-mode acceptance against external providers, batch import/group targeting, PMID/title full-text discovery, PDF preview/download and PDF-text indexing remain incomplete. DOCX/PDF document generation, team server/ACL/sync and Word integration also remain open. See [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) and [TESTBERICHT_v0.4.0.md](./TESTBERICHT_v0.4.0.md).

## Architecture

- `index.html` is generated from `original-v0.17.4/DIERS_RefHub_v0_16_6.html` by `build_pwa.py`.
- `pwa-bootstrap.js` provides local IndexedDB-backed APIs for the library and clinical evaluations. Research API calls go directly from the browser to the named public providers; no local Python backend or user credential is involved.
- `service-worker.js` caches the static app shell, not external provider responses or API data.
- Daily use requires only an HTTPS origin. Python is used only for development, migration or packaging.

## Files and reports

- [STARTANLEITUNG.md](./STARTANLEITUNG.md) – development start, local data and feature limits
- [AENDERUNGSLISTE_v0.4.0.md](./AENDERUNGSLISTE_v0.4.0.md) – changes and scope
- [ARCHITEKTUR_v0.4.0.md](./ARCHITEKTUR_v0.4.0.md) – design and constraints
- [TESTBERICHT_v0.4.0.md](./TESTBERICHT_v0.4.0.md) – verification results and limitations
- [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv) – requirement status and evidence
- [SHA256_MANIFEST.txt](./SHA256_MANIFEST.txt) – release file hashes (excludes itself)

## Quick start

For development with Python 3.11:

```powershell
Set-Location -LiteralPath 'C:\Pfad\zu\DIERS_RefHub_JAVA_v0_4_0'
py -3.11 -m http.server 8768 --bind 127.0.0.1
```

Open `http://127.0.0.1:8768/`. The static server does not provide a local RefHub backend. For workplace use, deploy the static files behind an internal HTTPS origin.
