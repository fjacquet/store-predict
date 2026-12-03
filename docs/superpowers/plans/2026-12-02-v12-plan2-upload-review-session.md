# v12 Plan 2 — App Shell, Upload, Review (style C), Session File Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A usable browser app: drop RVTools/LiveOptics file(s) or a session file, review VMs one by one (biggest capacity first, style C shading), adjust workloads / DRR / ignore / confirm, see live KPIs, save and restore the session as a file.

**Architecture:** Builds on Plan 1 engines (`web/src/engines/**`, pure). Parsing runs in a Web Worker (the only `xlsx` import site on the main bundle path). A Zustand store holds **inputs only** (rows, overrides, settings, scope, project name, view). One hook `useSizingView()` is the single `useMemo` that derives verdicts, scoped VMs, summary and KPIs. UI copies vatlas primitives (ThemeToggle, LanguageToggle, UploadZone, Chart, i18n setup, fieldset/aria-pressed toggle idiom).

**Tech Stack:** React 19, TypeScript strict, Zustand 5 (`import { create } from 'zustand'`), react-i18next (EN/FR/DE/IT, FR primary), TanStack Table + Virtual, ECharts SVG via single `Chart.tsx`, Zod v4 (session file boundary), Vitest + Testing Library, Biome.

**Spec:** `docs/superpowers/specs/2026-12-02-typescript-rewrite-design.md`

## Global Constraints

- Branch `feat/v12-typescript-rewrite`. Python under `src/store_predict` and `tests/` untouched.
- Privacy: no network calls; no dataset rows in `localStorage`/`sessionStorage`/IndexedDB. Only `storepredict-theme` and `storepredict-lang` keys may be persisted. Session data leaves the tab only through the user-initiated session-file download.
- Engines stay pure; React/Zustand only under `web/src/{store,hooks,components,app}`.
- `xlsx` is imported only from engine modules reached by `web/src/worker/parser.worker.ts`; the main bundle must not include SheetJS (assert in Task 3 via a build-output grep).
- ECharts: `echarts/core` + per-feature imports + `SVGRenderer`, only in `web/src/components/Chart.tsx`.
- All user-facing strings through i18next; keys in all four locales (`en`, `fr`, `de`, `it`); key-parity test enforced. No pre-formatted numbers inside strings (interpolate).
- Displayed DRR = DRR used in calculation (always from `effectiveDrr`).
- "Reviewed" = VM confirmed OR manually changed (workloads, drr, ignored). Reviewed % = reviewed provisioned MiB / total provisioned MiB of in-scope, non-ignored VMs.
- Unclassified VMs render in gold; classified in navy (Midnight Executive palette from `web/src/index.css`).
- Ruling P2-1: new ingest or session restore **replaces** rows and **clears** overrides (rowIndex is only stable per ingest).
- Ruling P2-2: per-file size cap 100 MiB, checked on the main thread before posting to the worker.
- Ruling P2-3: a VM's displayed category = the category of its override workload with the **lowest** DRR (ties: first in list); without override, verdict category.
- Ruling P2-4: CSP keeps `connect-src 'self'` and drops `'unsafe-inline'` from `script-src`; the theme FOUC script ships as `web/public/theme-init.js`.
- Shell commands prefixed with `rtk` where possible; Biome via `npx @biomejs/biome check .` in `web/`.
- Commit messages end with the attribution lines from the session's system reminder.

## Review Focus

1. **Huge inventories (10k+ VMs)** — table stays responsive: virtualized rows, no per-row `useMemo`, derivations only in `useSizingView`. Pinned in Task 5 (render test with 10 000 synthetic rows asserts < N DOM rows).
2. **Malformed or foreign session file** (wrong JSON, other app, newer schema, rowIndex not in rows) — rejected with a localized error, current state untouched. Pinned in Task 7.
3. **Second upload after edits** — previous overrides cleared, KPIs recomputed, reviewed % back to 0. Pinned in Task 3.
4. **Manual DRR input garbage** (empty, `0`, negative, `abc`, `1e9`) — empty/invalid clears the override; value must be finite > 0; upper bound 100. Pinned in Task 5.
5. **Language switch mid-review** — no state loss, numbers re-formatted with the new locale. Pinned in Task 2.

---

### Task 1: Engine follow-ups required by the UI

**Files:**
- Modify: `web/src/engines/sizing/calculate.ts`, `web/src/engines/sizing/sizing.test.ts`
- Create: `web/src/engines/sizing/review.ts`, `web/src/engines/sizing/review.test.ts`

**Interfaces:**
- Consumes: `VmRow`, `Verdict`, `VmOverride`, `SizingSettings`, `DrrTable`, `calculate`, `effectiveDrr` (Plan 1).
- Produces:
  ```ts
  export function displayCategory(verdict: Verdict, override: VmOverride | undefined, table: DrrTable): string  // Ruling P2-3
  export function isReviewed(override: VmOverride | undefined): boolean  // confirmed || workloads?.length || drr set || ignored
  export interface ReviewKpis { provisionedMib: number; requiredMib: number; effectiveDrr: number;
    unclassifiedMib: number; unclassifiedRequiredMib: number; reviewedMib: number; reviewedPct: number; vmCount: number }
  export function reviewKpis(summary: SizingSummary, verdicts: ReadonlyMap<number, Verdict>, overrides: ReadonlyMap<number, VmOverride>): ReviewKpis
  ```
- `calculate` uses `displayCategory` for the per-VM category and groups.

- [ ] **Step 1: Failing tests:** `display_category_uses_lowest_drr_workload` (override [File/General Purpose 2, Database/DB2 1.5] → `Database`); `display_category_without_override_is_verdict`; `is_reviewed_cases` (undefined → false; `{confirmed:true}` → true; `{drr:3}` → true; `{workloads:[]}` → false; `{ignored:true}` → true); `kpis_reviewed_pct` (two VMs 100/300 MiB, second confirmed → 75); `kpis_unclassified_mib` (only provenance `unclassified` and no override workloads counted); `kpis_empty_summary` → all zeros, reviewedPct 0.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/sizing` — FAIL.
- [ ] **Step 3: Implement**; update `calculate` to label via `displayCategory`; parity suite must stay green (no overrides → unchanged).
- [ ] **Step 4: Run** `cd web && npx vitest run src/engines src/__tests__` — PASS.
- [ ] **Step 5: Commit** `feat(web): review KPIs and display category`.

### Task 2: App shell, theme, i18n, CSP

**Files:**
- Create: `web/src/app/AppShell.tsx`, `web/src/components/ThemeToggle.tsx`, `web/src/components/LanguageToggle.tsx`, `web/src/hooks/useTheme.ts` (copied from vatlas, keys renamed `storepredict-theme` / `storepredict-lang`), `web/public/theme-init.js`, `web/src/i18n/index.ts`, `web/src/i18n/locales/{en,fr,de,it}/{common,upload,review}.json`, `web/src/i18n/keyParity.test.ts`, `web/src/app/AppShell.test.tsx`, `web/src/format.ts`, `web/src/format.test.ts`
- Modify: `web/src/App.tsx`, `web/src/main.tsx`, `web/index.html` (CSP per P2-4, `<script src="theme-init.js">`), `web/src/index.css` (fix stale FOUC comment), `web/biome.json` (remove vatlas leftovers `!docs/CONFIGURATION.md`, `tests/**` override), `web/src/test/setup.ts` (i18n init for tests, stale comment)

**Interfaces:**
- Produces: `type View = 'upload' | 'review' | 'concerns' | 'layout' | 'compute' | 'export'`; `AppShell({ children })` with header (title, project name, ThemeToggle, LanguageToggle) and a step nav; nav items for views not built yet are rendered disabled with a "coming in v12" tooltip, except `compute`, which is an external link to `https://fjacquet.github.io/presizion/` (`rel="noopener noreferrer"`, `target="_blank"`).
- `format.ts`: `formatTiB(mib: number, locale: string): string` (MiB → TiB, 1 decimal), `formatRatio(drr: number, locale: string): string` (`"3.4:1"` style with locale decimals), `formatPct(p: number, locale: string)`. Locale from `i18n.language`.
- i18n: namespaces `common`, `upload`, `review`; FR default (`fallbackLng: 'fr'`), detector order `localStorage` (`storepredict-lang`) then `navigator`. Port the wording of existing keys from `src/store_predict/i18n/locales/*.yaml` where an equivalent exists (review/upload/storage_model/tooltip groups).

- [ ] **Step 1: Failing tests:** `keyParity.test.ts` (same key paths across 4 locales for every namespace, namespaces auto-derived from `locales/en/`); `AppShell.test.tsx`: renders title, switching language to `de` changes nav labels and keeps the current view; compute nav item has the PreSizion href and `rel` containing `noopener`; `format.test.ts`: `formatTiB(1048576, 'fr')` → `"1,0 TiB"` (non-breaking spaces allowed — assert with a regex), `formatRatio(3.4,'en')` → `"3.4:1"`.
- [ ] **Step 2: Run** `cd web && npx vitest run src/i18n src/app src/format.test.ts` — FAIL.
- [ ] **Step 3: Implement** (copy + adapt vatlas files; no PWA).
- [ ] **Step 4: Run** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:run && npm run build` — PASS; `grep -c "unsafe-inline" dist/index.html` reports no `script-src` occurrence.
- [ ] **Step 5: Commit** `feat(web): app shell, theme, i18n, tightened CSP`.

### Task 3: Store, sizing view hook, parser worker, Upload screen

**Files:**
- Create: `web/src/store/sessionStore.ts`, `web/src/store/sessionStore.test.ts`, `web/src/hooks/useSizingView.ts`, `web/src/hooks/useSizingView.test.ts`, `web/src/worker/parser.worker.ts`, `web/src/worker/handleParse.ts`, `web/src/worker/handleParse.test.ts`, `web/src/hooks/useIngest.ts`, `web/src/components/UploadZone.tsx` (from vatlas), `web/src/app/UploadView.tsx`, `web/src/app/UploadView.test.tsx`, `web/src/data/reference.ts`
- Modify: `web/src/App.tsx`, `web/scripts/check-bundle-size.mjs` (copied from vatlas; adds an assertion that no main-thread chunk contains the string `SheetJS`)

**Interfaces:**
- `reference.ts`: `export const RULES: CompiledRule[]` (loadRules(rules.json)), `export const DRR_TABLE: DrrTable` (parseDrrCsv of `DRR.csv?raw`).
- Store (inputs only):
  ```ts
  interface SessionState {
    view: View; projectName: string; sourceNames: string[]; rows: VmRow[] | null;
    overrides: Map<number, VmOverride>; settings: SizingSettings;
    scope: { datacenters: string[]; clusters: string[] };   // empty array = all
    loadRows(rows: VmRow[], sourceNames: string[]): void;    // P2-1: clears overrides + scope, view → 'review'
    setOverride(rowIndex: number, patch: Partial<VmOverride>): void;  // patch merge; drr undefined removes it
    applyToMany(rowIndexes: number[], patch: Partial<VmOverride>): void;
    setSettings(patch: Partial<SizingSettings>): void; setScope(scope: SessionState['scope']): void;
    setProjectName(name: string): void; setView(v: View): void; reset(): void;
  }
  export const useSessionStore
  ```
- `useSizingView()` returns `{ verdicts: Map<number, Verdict>; inScope: VmRow[] (sorted provisioned desc); summary: SizingSummary; kpis: ReviewKpis; datacenters: string[]; clusters: string[]; maxProvisionedMib: number }` — the only `useMemo` in non-test `src/`.
- Worker protocol: request `{ kind: 'parse'; files: { name: string; bytes: ArrayBuffer }[] }` (transferables); response `{ kind: 'ok'; rows: VmRow[] } | { kind: 'error'; message: string }`. `handleParse(req)` is the pure function the worker calls (testable without a Worker). `IngestionError.message` is returned as-is (it never contains VM names).
- `useIngest()` → `{ ingestFiles(files: File[]): Promise<void>; busy: boolean; error: string | null }`; rejects any file > 100 MiB (P2-2) with an i18n message before reading it; a `.json` file goes to session restore (Task 7 provides `parseSession`; until then show "unsupported").
- UploadView: project name input, UploadZone accepting `.xlsx,.csv,.zip,.json`, up to 2 data files, busy state, error alert (role="alert").

- [ ] **Step 1: Failing tests:** `sessionStore.test.ts`: `load_rows_clears_overrides_and_scope` (Review Focus 3), `apply_to_many_merges`, `set_override_drr_undefined_removes`; `handleParse.test.ts`: synthetic RVTools workbook (XLSX.utils) → `ok` with rows; garbage bytes → `error` with the IngestionError message; `useSizingView.test.ts`: rows sorted by provisioned desc, scope filter by cluster, kpis from engines; `UploadView.test.tsx`: file over 100 MiB (fake `File` with overridden `size`) shows the size error and does not call the worker; three data files → error.
- [ ] **Step 2: Run** `cd web && npx vitest run src/store src/worker src/hooks src/app/UploadView.test.tsx` — FAIL.
- [ ] **Step 3: Implement.** Worker entry imports `../privacy/fetchGuard` first. Vite worker via `new Worker(new URL('../worker/parser.worker.ts', import.meta.url), { type: 'module' })`.
- [ ] **Step 4: Run** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:run && npm run build && npm run check:bundle-size` — PASS (no SheetJS in main chunks).
- [ ] **Step 5: Commit** `feat(web): store, sizing view, parser worker, upload screen`.

### Task 4: KPI strip, settings bar, workload chart

**Files:**
- Create: `web/src/components/Chart.tsx` (from vatlas, only `BarChart` + Grid/Tooltip/Legend registered), `web/src/theme/echartsTheme.ts` (from vatlas), `web/src/app/review/KpiStrip.tsx`, `web/src/app/review/SettingsBar.tsx`, `web/src/app/review/WorkloadChart.tsx`, tests alongside

**Interfaces:**
- `KpiStrip({ kpis, unclassifiedDrr })`: four raised gradient cards (style C): Provisioned (TiB + VM count), Required (TiB + effective ratio), Unclassified (gold card: TiB @ `unclassifiedDrr`), Reviewed (pct + progress bar `role="progressbar"` with `aria-valuenow`).
- `SettingsBar`: storage model `<fieldset role="group">` with three `aria-pressed` buttons (vatlas toggle idiom); Unclassified DRR number input (min 1, max 100, step 0.1; invalid input ignored); scope multi-selects for datacenter and cluster (empty = all).
- `WorkloadChart({ groups })`: horizontal bar of required TiB per workload group, unclassified bar gold.

- [ ] **Step 1: Failing tests:** KPI strip shows formatted values for a fixed `ReviewKpis` in `fr` and `en`; progressbar `aria-valuenow` equals rounded pct; SettingsBar: clicking PowerFlex calls `setSettings({storageModel:'powerflex'})` and that button gets `aria-pressed="true"`; unclassified DRR input `abc` / `0` / `150` does not call `setSettings`, `2.5` does; Chart renders an `<svg>`.
- [ ] **Step 2: Run** focused tests — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** focused tests + `npm run check:bundle-size` (echarts chunk ≤ 300 KB gz, same gate as vatlas) — PASS.
- [ ] **Step 5: Commit** `feat(web): KPI strip, settings bar, workload chart`.

### Task 5: Review table (style C) with per-row and bulk actions

**Files:**
- Create: `web/src/app/review/ReviewTable.tsx`, `web/src/app/review/WorkloadPicker.tsx`, `web/src/app/review/ReviewView.tsx`, `web/src/app/review/rowShade.ts`, tests alongside

**Interfaces:**
- `rowShade(provisionedMib: number, maxMib: number, unclassified: boolean, theme: 'light'|'dark'): string` → CSS `background` value: linear-gradient bar whose filled width = `provisioned/max` (0–100 %), navy (`--color-primary-*`) or gold (`--color-accent-500`), opacity tuned per theme so light mode text contrast ≥ 4.5:1.
- Columns (virtualized TanStack Table + Virtual, flex layout header = body as in vatlas DataTable gotcha): select checkbox · confirm ✓ (toggle) · VM name · OS · cluster · provisioned TiB · workload (button showing display category, opens WorkloadPicker) · provenance chip (rule name in `title`; rule / OS fallback / manual / unclassified) · DRR (number input; shows effective DRR as placeholder; P2 Review Focus 4 validation) · required TiB · ignore toggle · peak IOPS (column present only when any row has `peakIops !== null`).
- Default sort: provisioned desc. Filters: text search (VM/OS), provenance chips (multi), reviewed/unreviewed.
- Bulk bar (visible when ≥ 1 selected): set workloads (WorkloadPicker), confirm, ignore, un-ignore — all through `applyToMany`.
- `WorkloadPicker({ value: Workload[], onChange })`: dialog (`<dialog>` element, focus-trapped, Esc closes) listing DRR table entries grouped by category with ratio; multi-select; shows the resulting effective DRR (lowest).
- Ignored rows rendered greyed (opacity) and excluded from KPIs (engine already excludes).
- `ReviewView` = SettingsBar + KpiStrip + WorkloadChart + ReviewTable; empty state links back to Upload.

- [ ] **Step 1: Failing tests:** `rowShade` width for 50/100 → `50%`, gold for unclassified; table renders ≤ 60 `role="row"` elements for 10 000 rows (Review Focus 1); default first row is the largest VM; DRR input: `''` clears, `'0'`/`'-1'`/`'abc'`/`'1e9'` rejected (no store change, input shows invalid state), `'2.5'` sets override; confirm toggle makes `kpis.reviewedPct` rise; bulk: select 2 rows → ignore → both greyed and KPI provisioned drops; WorkloadPicker: choose Oracle + DB2 → effective DRR 1.5 shown and category label `Database`; Esc closes picker.
- [ ] **Step 2: Run** focused tests — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:run` — PASS.
- [ ] **Step 5: Commit** `feat(web): review table with style C shading and bulk actions`.

### Task 6: Session file save / restore

**Files:**
- Create: `web/src/engines/session/sessionFile.ts`, `web/src/engines/session/sessionFile.test.ts`, `web/src/app/SessionButtons.tsx`, `web/src/app/SessionButtons.test.tsx`
- Modify: `web/src/hooks/useIngest.ts` (route `.json` to restore), `web/src/app/AppShell.tsx` (Save button in header when rows loaded)

**Interfaces:**
- ```ts
  export const SESSION_SCHEMA_VERSION = 1
  export interface SessionFileV1 { app: 'store-predict'; schemaVersion: 1; savedAt: string; projectName: string;
    sourceNames: string[]; rows: VmRow[]; overrides: [number, VmOverride][]; settings: SizingSettings;
    scope: { datacenters: string[]; clusters: string[] } }
  export function serializeSession(s: Omit<SessionFileV1,'app'|'schemaVersion'|'savedAt'>, now: Date): string
  export function parseSession(text: string): SessionFileV1   // Zod; throws SessionFileError(code)
  export class SessionFileError extends Error { constructor(readonly code: 'invalid_json'|'not_store_predict'|'unsupported_version'|'invalid_content') }
  ```
- Engine module is pure (no DOM). Zod schema validates every VmRow field type, overrides' rowIndex exists in rows, DRR values finite > 0, settings enum.
- Save: `Blob` + `URL.createObjectURL` + temporary `<a download="storepredict-<project>-<YYYYMMDD>.json">`; revoke URL after click. Restore: `store.loadRows` then set overrides/settings/scope/projectName in one store action `restoreSession(file: SessionFileV1)` (add to store).
- Errors map to i18n keys `upload:session.<code>`.

- [ ] **Step 1: Failing tests:** round-trip (serialize → parse → equal, Map ↔ entries); `invalid_json`; `not_store_predict` (`{"app":"vatlas"}`); `unsupported_version` (schemaVersion 2); `invalid_content` (override for rowIndex 99 with 3 rows; drr `-1`; missing `vmName`); restore keeps current state untouched on error (Review Focus 2); pure helper `sessionFileName(project: string, date: Date): string` → `storepredict-acme-20261202.json` (project slugified, empty → `session`). No mocks/spies (repo rule): the download click wiring is covered by Task 7's integration test through the pure serializer.
- [ ] **Step 2: Run** focused tests — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** focused tests — PASS.
- [ ] **Step 5: Commit** `feat(web): session file save and restore`.

### Task 7: End-to-end integration test and plan closure

**Files:**
- Create: `web/src/__tests__/app.integration.test.tsx`
- Modify: `CHANGELOG.md` (Unreleased: app shell, upload, review, session file; rulings P2-1..P2-4), `CLAUDE.md` v12 section (store/hook/worker layout, one line each)

- [ ] **Step 1: Write the integration test** (jsdom): render `<App/>`; call `handleParse` with a synthetic RVTools workbook of 5 VMs (SQL server, Windows generic, Linux generic, unknown OS, template) and feed the result through `useSessionStore.getState().loadRows`; assert review shows 4 rows (template dropped), first row is the largest, unclassified row has the gold shade class/style, KPIs match `calculate`; set PowerVault → required = provisioned; confirm two rows → reviewed % > 0; serialize the session via the Save path's pure serializer, `reset()`, restore it, assert identical KPIs and reviewed %; switch language to `it` and assert KPIs still present (Review Focus 5).
- [ ] **Step 2: Run** it — PASS after fixing any integration gaps found (fix in the owning module, with a unit test).
- [ ] **Step 3: Full gate:** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:coverage && npm run build && npm run check:bundle-size && npm run check:supply-chain`; parity suite still 6/6 locally.
- [ ] **Step 4: Manual smoke** (record in the task report): `npm run dev`, load each local sample (no names in the report), confirm the review renders, shading visible in light and dark themes, save + restore works.
- [ ] **Step 5: Commit** `docs: v12 plan 2 closure`.
