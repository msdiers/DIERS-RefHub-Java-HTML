# DIERS RefHub JAVA / PWA v0.12.0

v0.12.0 continues the independent PWA version line. Earlier versions and the original source snapshot remain unchanged. The application preserves the original RefHub interface and keeps each user's private library in that browser profile.

## What is new

- An optional same-origin Python team server provides shared collections, owner/editor/reader roles, explicit membership, revisioned bibliographic references, audit history, token revocation and database backup.
- Private references are shared only after a user selects them. The server accepts an allowlist of bibliographic fields; private notes, tags, assessments and PDFs are not included.
- Team snapshots and an offline outbox are stored separately in IndexedDB by server origin and user. The bearer token is held in memory during the session; offline sign-in uses a verifier, not a stored token.
- The Service Worker caches the static app shell only. All `/v1/` team API requests bypass it, and cache versions include the Service Worker source so updates discard stale API entries.
- When one or more references are checked, **PDFs als ZIP exportieren** downloads a ZIP containing every locally attached PDF for those references. It does not upload or modify the PDFs; references without attachments are reported.
- Team PDFs are shared separately from reference metadata. An owner or editor must choose a local PDF and confirm its upload for a specific team reference. Collection members can download it; readers cannot upload or remove it. Private originals are not changed, and team PDFs are not cached offline.
- Owners and editors can independently grant or revoke reader download access for each team PDF. Reader access is checked both in the listing and on direct file requests; existing v0.7 files without an ACL entry retain the previous member-readable behavior.
- DOI import now resolves metadata through the official Crossref and OpenAlex public APIs. The application compares both records, supplements missing fields, highlights disagreements for manual selection and shows a review preview before a reference is saved. Only the DOI is sent to these providers; private library fields are not included.
- The Export Studio can create a DOCX from its reviewed preview and can import validated DOTX templates. These Word endpoints are intentionally limited to a local `localhost`/`127.0.0.1` server. PDF conversion uses the existing local Word/LibreOffice helper and needs acceptance on the target installation.
- The Export Studio can use the current filtered library view as its reference scope. Search results and group views are snapshotted as reference IDs when opening the studio; an empty view remains empty rather than expanding to the full library.
- Reusable export profiles can save the current filtered view as criteria, not fixed reference IDs. Re-running a profile re-evaluates search and filters against current records and group membership.

This is an incomplete pilot/development release, not a production or security acceptance. Server platform, enterprise TLS/certificate policy, identity integration (for example AD), load targets and deployment remain open. Local administrator-managed bearer tokens are a prototype. Offline browser data are unencrypted, and a server cannot recall copies held by disconnected clients.

## Scope limits

Shared PDF attachments are supported per team reference with an 8 MiB limit and server-side role checks, including a per-file reader-download permission. Reader permission is role-based for each file, not individually assigned to named readers. Full CSL validation, Windows installation, production identity management, scheduled backup/restore operations, load acceptance and several requirements from the specification remain open. Local attached PDFs can be exported as a ZIP from selected references. Existing clinical functionality remains local. See [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv), [TESTBERICHT_v0.12.0.md](./TESTBERICHT_v0.12.0.md) and [02_SCOPE_0_17_MULTIUSER.md](./references/Anforderungen/02_SCOPE_0_17_MULTIUSER.md).

## Architecture and start

- `index.html` is generated from `original-v0.17.4/DIERS_RefHub_v0_16_6.html` by `build_pwa.py`.
- `pwa-bootstrap.js` provides local IndexedDB storage and the browser team adapter.
- `team_server.py` serves the app and authenticated `/v1/` API from one origin. Non-loopback binding requires a TLS certificate and private key.
- Run instructions and the local pilot limitations are in [STARTANLEITUNG.md](./STARTANLEITUNG.md).

## Release files

- [AENDERUNGSLISTE_v0.12.0.md](./AENDERUNGSLISTE_v0.12.0.md)
- [ARCHITEKTUR_v0.12.0.md](./ARCHITEKTUR_v0.12.0.md)
- [TESTBERICHT_v0.12.0.md](./TESTBERICHT_v0.12.0.md)
- [AENDERUNGSLISTE_v0.11.0.md](./AENDERUNGSLISTE_v0.11.0.md)
- [ARCHITEKTUR_v0.11.0.md](./ARCHITEKTUR_v0.11.0.md)
- [TESTBERICHT_v0.11.0.md](./TESTBERICHT_v0.11.0.md)
- [AENDERUNGSLISTE_v0.10.0.md](./AENDERUNGSLISTE_v0.10.0.md)
- [ARCHITEKTUR_v0.10.0.md](./ARCHITEKTUR_v0.10.0.md)
- [TESTBERICHT_v0.10.0.md](./TESTBERICHT_v0.10.0.md)
- [AENDERUNGSLISTE_v0.9.0.md](./AENDERUNGSLISTE_v0.9.0.md)
- [ARCHITEKTUR_v0.9.0.md](./ARCHITEKTUR_v0.9.0.md)
- [TESTBERICHT_v0.9.0.md](./TESTBERICHT_v0.9.0.md)
- [AENDERUNGSLISTE_v0.8.0.md](./AENDERUNGSLISTE_v0.8.0.md)
- [ARCHITEKTUR_v0.8.0.md](./ARCHITEKTUR_v0.8.0.md)
- [TESTBERICHT_v0.8.0.md](./TESTBERICHT_v0.8.0.md)
- [AENDERUNGSLISTE_v0.7.0.md](./AENDERUNGSLISTE_v0.7.0.md)
- [ARCHITEKTUR_v0.7.0.md](./ARCHITEKTUR_v0.7.0.md)
- [TESTBERICHT_v0.7.0.md](./TESTBERICHT_v0.7.0.md)
- [AENDERUNGSLISTE_v0.6.0.md](./AENDERUNGSLISTE_v0.6.0.md)
- [ARCHITEKTUR_v0.6.0.md](./ARCHITEKTUR_v0.6.0.md)
- [TESTBERICHT_v0.6.0.md](./TESTBERICHT_v0.6.0.md)
- [PARITAETSMATRIX.csv](./PARITAETSMATRIX.csv)
- [SHA256_MANIFEST.txt](./SHA256_MANIFEST.txt) (generated by `tools/package_release.py`)
