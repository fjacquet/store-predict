# Architecture

## Overview

StorePredict is a browser-only web app for Dell pre-sales engineers. It ingests VMware workload exports, classifies each VM into a workload category by rules, applies Data Reduction Ratios (DRR) for PowerStore, and produces datastore layout proposals and PPTX/XLSX deliverables. There is no backend: everything runs in the browser and the app is served as static files from GitHub Pages.

Stack: React 19, TypeScript (strict), Vite, Tailwind v4, Zustand, react-i18next, Zod, SheetJS, ECharts, pptxgenjs-plus, Biome and Vitest.

## Pipeline

```mermaid
flowchart TD
    Upload["Upload .xlsx / .csv / .zip / session .json"] --> Worker["parser.worker.ts<br/>(only SheetJS import site)"]
    Worker --> Detect["Format detection by content"]
    Detect --> RV["RVTools parser"]
    Detect --> LO["LiveOptics parser"]
    RV --> Merge["Merge"]
    LO --> Merge
    Merge --> Store["Zustand store<br/>rows, overrides, settings, scope"]
    Store --> View["useSizingView<br/>(the only useMemo)"]
    View --> Classify["Classification<br/>rules + OS fallback, else Unclassified"]
    Classify --> Sizing["Sizing<br/>Provisioned / DRR"]
    Sizing --> Screens["Review (with scope filter) / Concerns / Layout"]
    Sizing --> Export["export.worker.ts<br/>PPTX + XLSX"]
```

## Layers

- **Engines** (`src/engines/`): pure functions with no React, DOM or Zustand imports.
  - `parser/`: RVTools and LiveOptics parsers, zip handling, merge. Zod validates at this boundary.
  - `classify/`: rule matcher and the Python-to-JS regex translation for `rules.json`. Every verdict carries its rule name as provenance.
  - `sizing/`: DRR table, effective DRR (manual DRR, lowest DRR across multiple workloads, storage model) and capacity calculation.
  - `health/`: health checks (`healthChecks.ts`) and the localized concerns CSV (`concernsCsv.ts`).
  - `layout/`: datastore placement (`layout.ts`), IOPS defaults (`iops.ts`), strategy recommendation and constraint validation (`models.ts`).
  - `session/`: `serializeSession` and `parseSession` for the session file.
  - `export/`: `model.ts` builds the ExportModel from the same view the screens use; `pptx/` and `xlsx/` build the files.
- **State** (`src/store/sessionStore.ts`): Zustand holds inputs only (rows, overrides, settings, scope, view). `loadRows` and `restoreSession` replace everything.
- **Derivation** (`src/hooks/useSizingView.ts`): the only `useMemo`. It derives verdicts, in-scope rows, summary and KPIs from the store.
- **Workers** (`src/worker/`): `parser.worker.ts` with pure `handleParse.ts`, and `export.worker.ts` with pure `handleExport.ts`. Hooks `useIngest` and `useExport` drive them.
- **UI** (`src/app/`): `UploadView`, `review/`, `concerns/`, `layout/`, `export/` and `SessionButtons`.
- **Privacy** (`src/privacy/fetchGuard.ts`): blocks network calls from page code.

## Data

`src/data/rules.json`, `DRR.csv` (semicolon-delimited) and `IOPS.csv` are bundled at build time and edited by hand. They are reference data, not logic.

### Storage models

| Platform | Dedup | Compression | DRR source |
|----------|-------|-------------|------------|
| PowerStore | yes | yes | Per workload from `DRR.csv` |
| PowerFlex | no | yes | Flat 2.0 |
| PowerVault | no | no | Flat 1.0 |

### Calculation

Per VM, `required = provisioned / DRR`. A VM with several workloads uses the lowest (most conservative) DRR; a manual DRR wins over both. VMs no rule matches are Unclassified and use one session-level DRR, defaulting to the `Unknown (Reducible)` row of `DRR.csv`.

### Layout

Three strategies produce datastore placements, with constraints for datastore size, VMs per datastore and IOPS per datastore:

- **Consolidation**: multi-dimensional best-fit-decreasing, minimizing datastore count.
- **Performance**: mission-critical isolation plus HOT/WARM/COLD tiers.
- **Uniform**: longest-processing-time across equal bins.

Without performance data, VM IOPS come from `IOPS.csv`, looked up by `Category/Subcategory`.

## Session and storage

Session state lives in memory only. The user saves it as a JSON file (validated with Zod on restore). The browser keeps just two `localStorage` keys: `storepredict-theme` and `storepredict-lang`.

## Deployment

One GitHub Actions workflow (`.github/workflows/pages.yml`) builds the app (Vite `base` `/store-predict/`) and MkDocs (under `/docs/`) into a single Pages artifact. CSP in `index.html` keeps `connect-src 'self'`. CI runs typecheck, Biome, Vitest with an engines coverage gate of 75 %, build, bundle-size and supply-chain checks.

## Technology stack

| Layer | Technology |
|-------|-----------|
| UI | React 19, Tailwind v4 |
| State | Zustand |
| i18n | react-i18next (EN/FR/DE/IT) |
| Parsing | SheetJS (in a worker), fflate, Zod |
| Charts | ECharts (SVG renderer) |
| Export | pptxgenjs-plus, SheetJS |
| Testing | Vitest, Testing Library |
| Lint and format | Biome |
| Documentation | MkDocs Material |
| Hosting | GitHub Pages |
