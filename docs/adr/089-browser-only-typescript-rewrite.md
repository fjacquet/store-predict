# ADR-089: Browser-only TypeScript rewrite (v12)

## Status

Accepted, 2026-12-03. Supersedes the Python-specific ADRs marked "Superseded by 089" in the [index](index.md): 001, 007, 008, 010, 020, 022-028, 030-033, 039-041, 044, 046-049, 051, 054, 060, 063, 066, 067, 069-071, 073-075, 080, 082-085, 087. It amends 045 (ECharts is now used directly, not through NiceGUI), 059 (IOPS defaults are looked up by `Category/Subcategory`) and 086 (PPTX is built with pptxgenjs-plus).

## Context

The Python/NiceGUI implementation had become painful to run and maintain:

- server-side session leaks, a `STORAGE_SECRET` to manage, and tab-storage expiry;
- locale bugs in `io_bound` report generation;
- a 633 MB Docker image;
- a semantic-router dependency chain that kept generating CVE bumps.

Classification measured on real exports showed the semantic tier labelled every VM it could not match by rule, with scores bunched in a narrow band. The result looked confident and was mostly noise. ADR-080 then turned "unknown" into "File, DRR 2" on size alone. Neither is a defensible sizing number.

The goal, in the owner's words: easy to size, forget fast, no trace.

## Decision

- **Stack:** React 19, TypeScript strict, Vite, Tailwind v4, Zustand, react-i18next (EN/FR/DE/IT, FR primary), Zod at the parser boundary, SheetJS, ECharts, Biome and Vitest. This is the same stack and model as the sibling vAtlas project.
- **Browser-only:** no backend, no telemetry. Parsing and export run in Web Workers. Customer data never leaves the browser (`fetchGuard`, CSP `connect-src 'self'`). Dataset rows are never written to browser storage; only the theme and language keys are.
- **Hosting:** GitHub Pages. One workflow publishes the app at `/store-predict/` and the MkDocs site under `/store-predict/docs/`, with redirect stubs for the old doc URLs.
- **Classification:** rules or `Unclassified`. The semantic tier and the ADR-080 size reroute are dropped. OS-fallback rules are re-enabled with their own provenance label. A single session-level Unclassified DRR, agreed with the customer, is shown in the KPIs and the deck.
- **Exports:** PPTX (pptxgenjs-plus) and XLSX (SheetJS). PDF is dropped; PPTX is the customer deliverable.
- **Session:** a JSON file the user downloads and re-uploads, validated with Zod. Python session archives are not importable.
- **Repository:** the Python app, Docker, chunked upload and the parity oracle are removed. The TypeScript app sits at the repo root. `src/data/rules.json`, `DRR.csv` and `IOPS.csv` are the hand-edited source of truth.

## Consequences

- No server to run, patch or secure; no image to build; no CVE churn from the Python chain.
- Users move to a new URL. Existing Python session archives cannot be restored; sessions must be rebuilt from the original exports.
- Sizing numbers change where v11 guessed: unmatched VMs are shown as Unclassified at the agreed DRR, and layout IOPS defaults are now looked up by `Category/Subcategory`.
- The Python test suite and parity oracle are gone. Engines are covered by synthetic-fixture Vitest tests with a 75 % coverage gate.
- Old ADRs stay in the repository as history; only their index status changes.
