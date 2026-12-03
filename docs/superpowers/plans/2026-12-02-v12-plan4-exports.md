# v12 Plan 4 — PPTX and Excel Exports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The customer deliverables: a branded PPTX sizing deck (pptxgenjs-plus) and an Excel workbook (SheetJS), generated in the browser from the current session, plus the Export screen (project name, optional customer logo, deck language).

**Architecture:** A pure `buildExportModel()` turns the current view (summary, KPIs, health, layout, settings, project) plus pre-translated strings into a plain serializable `ExportModel`. An export Web Worker (fetchGuard first, like the parser worker) builds the PPTX or XLSX from that model and posts back the bytes; the main thread downloads them. Deck design copies vatlas's Midnight Executive PPTX primitives (`/Users/fjacquet/Projects/vatlas/src/engines/export/pptx/{theme.ts,primitives/*,slides/titleSlide.ts}`) and the Python deck's slide list.

**Tech Stack:** pptxgenjs-plus (fork of pptxgenjs, same API), SheetJS (CDN tarball pin), React 19, Zustand, i18next, Vitest, fflate (tests read the .pptx zip).

**Spec:** `docs/superpowers/specs/2026-12-02-typescript-rewrite-design.md`

## Global Constraints

- Branch `feat/v12-typescript-rewrite`; Python untouched.
- Dependency: `pptxgenjs-plus` pinned to an exact version (`npm view pptxgenjs-plus version`), added to the supply-chain check's allow logic if it inspects names; no `pptxgenjs` package. Its import is confined to `web/src/engines/export/pptx/**`, reached only from `web/src/worker/export.worker.ts` (bundle gate: neither pptxgenjs-plus nor SheetJS in main-thread chunks).
- Behaviour/content source of truth: `src/store_predict/services/pptx_report.py` (slide list, order, conditional slides, palette constants, font rule: Arial text + Consolas numerals) and `src/store_predict/services/excel_report.py` (sheets, columns). PDF is not ported.
- Displayed = used: every number in the exports comes from the same engines/view the screens use (summary, kpis, health, proposals, recommended, hasPerformanceData). No recomputation with different inputs.
- Exports carry customer data by nature; they leave the tab only by user-initiated download. No network.
- All labels pre-translated on the main thread into `ExportStrings` (deck language selectable: en/fr/de/it, default = current UI language). No i18n init inside the worker.
- Spreadsheet cells that may hold user/customer text are passed through the formula-lead guard (`= + - @ \t \r` → prefixed `'`), same rule as `concernsCsv`.
- P3-R4: when `hasPerformanceData` is false, the layout slide and Layout sheet carry the "IOPS assumed (50 per VM) — indicative" note.
- UI rules: i18n keys in 4 locales (key parity), no `vi.mock`/`vi.spyOn`, `useMemo` only in `web/src/hooks/useSizingView.ts`, style C, a11y.
- Shell commands prefixed with `rtk` where possible; Biome via `npx @biomejs/biome check .` in `web/`.
- Commit messages end with the attribution lines from the session's system reminder.

## Review Focus

1. **Empty or tiny session** (0 in-scope VMs, 1 VM, no findings, no performance data) — both exports still produce a valid file with the conditional slides/sheets omitted as in Python. Pinned in Tasks 3 and 4.
2. **Hostile text in project name / VM names / cluster names** (formula leads, very long strings, emoji, `<`/`&`) — workbook cells guarded; deck text not broken (pptxgenjs escapes XML). Pinned in Tasks 3 and 4.
3. **Logo upload abuse** (SVG, huge file, wrong magic bytes, extension lie) — rejected with a localized message; only PNG/JPEG within Python's `_MAX_LOGO_BYTES` and dimension limits. Pinned in Task 5.
4. **Deck language ≠ UI language** — every string in the deck in the chosen language, numbers formatted with that locale. Pinned in Task 3.
5. **Large inventory (10k VMs)** — VM-detail sheet complete; generation off the main thread; UI shows busy state and stays responsive. Pinned in Tasks 4 and 5.

---

### Task 1: Export model and strings

**Files:**
- Create: `web/src/engines/export/model.ts`, `web/src/engines/export/model.test.ts`, `web/src/app/export/exportStrings.ts`, `web/src/app/export/exportStrings.test.ts`, `web/src/i18n/locales/{en,fr,de,it}/export.json`

**Interfaces:**
- ```ts
  export type ExportLocale = 'en' | 'fr' | 'de' | 'it'
  export interface ExportVm { name: string; os: string; cluster: string; datacenter: string; category: string; subcategory: string;
    provenance: 'rule' | 'os_fallback' | 'manual' | 'unclassified'; ruleName: string; provisionedMib: number; inUseMib: number;
    drr: number; requiredMib: number; peakIops: number | null; reviewed: boolean }
  export interface ExportModel {
    projectName: string; generatedAt: string /* ISO date */; locale: ExportLocale;
    storageModel: StorageModel; unclassifiedDrr: number;
    kpis: ReviewKpis; groups: WorkloadGroup[]; vms: ExportVm[];           // in-scope, non-ignored, provisioned desc
    ignoredCount: number;
    health: { totalVmsChecked: number; findings: Array<Omit<HealthFinding,'titleKey'|'detailKey'|'remediationKey'> & { title: string; detail: string; remediation: string }> };
    layout: { proposals: LayoutProposal[]; recommended: Strategy; hasPerformanceData: boolean; constraints: PlacementConstraints };
    logo: { bytes: Uint8Array; mime: 'image/png' | 'image/jpeg' } | null }
  export function buildExportModel(input: { rows: VmRow[]; summary: SizingSummary; kpis: ReviewKpis; verdicts: ReadonlyMap<number, Verdict>;
    overrides: ReadonlyMap<number, VmOverride>; settings: SizingSettings; health: HealthResult; layout: { proposals: LayoutProposal[]; recommended: Strategy; hasPerformanceData: boolean };
    constraints: PlacementConstraints; projectName: string; locale: ExportLocale; now: Date; logo: ExportModel['logo'];
    translate: (key: string, opts?: Record<string, unknown>) => string }): ExportModel
  export type ExportStrings = Record<string, string>
  export function buildExportStrings(locale: ExportLocale): ExportStrings   // uses i18n.getFixedT(locale, 'export'); app layer, not engine
  ```
- `export.json` holds every deck/workbook label (slide titles, KPI labels, table headers, sheet names, notes, footer). Port wording from Python `pptx.*` / `excel.*` / `report.*` yaml keys; FR primary.

- [ ] **Step 1: Failing tests:** model: vms sorted provisioned desc, ignored excluded and counted, provenance `manual` when override workloads present, health findings translated via the passed `translate`, numbers identical to the inputs (same objects' values); strings: `buildExportStrings('de')` returns German for a known key while UI language is `fr`; every key of `en/export.json` present in the result.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/export src/app/export` — FAIL.
- [ ] **Step 3: Implement** (model is pure; strings in the app layer).
- [ ] **Step 4: Run** same + keyParity — PASS.
- [ ] **Step 5: Commit** `feat(web): export model and strings`.

### Task 2: Export worker and download plumbing

**Files:**
- Create: `web/src/worker/export.worker.ts`, `web/src/worker/handleExport.ts`, `web/src/worker/handleExport.test.ts`, `web/src/hooks/useExport.ts`, `web/src/hooks/useExport.test.tsx`, `web/src/download.ts`, `web/src/download.test.ts`
- Modify: `web/package.json` (pptxgenjs-plus exact pin), `web/scripts/check-bundle-size.mjs` (assert no `pptxgenjs`/`PptxGenJS`/`SheetJS` marker in non-worker chunks), `web/src/app/SessionButtons.tsx` (reuse `download.ts`)

**Interfaces:**
- Request `{ kind: 'pptx' | 'xlsx'; model: ExportModel; strings: ExportStrings }` (logo bytes transferred); response `{ kind: 'ok'; bytes: ArrayBuffer; filename: string } | { kind: 'error'; code: 'build_failed' }`.
- `handleExport(req): Promise<Response>` — pure dispatcher calling `buildPptx(model, strings)` / `buildXlsx(model, strings)` (Tasks 3/4 provide them; until then stub builders return a minimal valid file and are replaced, not kept).
- Filenames: `storepredict-<slug>-<YYYYMMDD>.pptx|.xlsx` via the existing slug helper.
- `download(bytes: BlobPart, filename: string, mime: string): void` — Blob + object URL + anchor, revoke deferred (shared with SessionButtons).
- `useExport()` → `{ exportAs(kind, opts: { locale; logo }): Promise<void>; busy: boolean; error: string | null }`; builds the model from `useSizingView` + `useHealthView` + `useLayoutView` + store.

- [ ] **Step 1: Failing tests:** handleExport returns `ok` with non-empty bytes for both kinds on a tiny model; a throwing builder → `{kind:'error', code:'build_failed'}` without leaking the message; useExport sets busy during the call and error on failure (drive with a real Worker-like class assigned to globalThis and restored in finally, as UploadView tests do).
- [ ] **Step 2: Run** focused tests — FAIL.
- [ ] **Step 3: Implement**; worker imports `../privacy/fetchGuard` first.
- [ ] **Step 4: Run** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:run && npm run build && npm run check:bundle-size && npm run check:supply-chain` — PASS.
- [ ] **Step 5: Commit** `feat(web): export worker and download plumbing`.

### Task 3: PPTX deck

**Files:**
- Create: `web/src/engines/export/pptx/{theme.ts,primitives.ts,builder.ts}`, `web/src/engines/export/pptx/slides/{title,execSummary,drrStory,workloadMix,recommendation,breakdown,layoutStrategies,findings}.ts`, `web/src/engines/export/pptx/builder.test.ts`, `web/src/engines/export/pptx/readPptx.test-util.ts`

**Interfaces:**
- `buildPptx(model: ExportModel, strings: ExportStrings): Promise<ArrayBuffer>` — 16:9 (13.333 × 7.5 in), Midnight Executive palette constants copied verbatim from `pptx_report.py` (`_PRIMARY 3245B7`, `_DEEP 1E2761`, `_GOLD F9B935`, `_CANVAS F8FAFC`, `_INK 0F172A`, `_MUTED 64748B`, `_LINE E2E8F0`, `_ICE B0C2F9`, `_RED DF202E`, `_ORANGE EF8700`), fonts Arial + Consolas numerals, header band + gold rule + footer (project, date, page) on every slide.
- Slide order exactly as `generate_report_pptx`: title (project, date, optional customer logo) → exec summary (KPI cards: provisioned, required, effective DRR, VM count, unclassified @ DRR, reviewed %) → DRR story → workload mix (native bar/donut chart) → recommendation (incl. findings counts + recommended layout) → appendix: breakdown table (groups) → layout strategies (only if VMs > 0; includes P3-R4 note when no performance data) → findings (only if findings exist) → charts slide (native charts; the Python Sankey image is dropped — document in CHANGELOG).
- `readPptx(bytes): { slideCount: number; slideTexts: string[] }` test utility: unzip with fflate, read `ppt/slides/slideN.xml`, extract `<a:t>` text.

- [ ] **Step 1: Failing tests:** full model → slide count = 9 and slide order by title text; no findings → findings slide absent; 0 VMs → layout slide absent and file valid; deck in `de` while UI `fr` → slide 1 title text is German; project name `=HYPERLINK("x")` and `<b>&` appear verbatim in slide text (XML-escaped by the library, decoded by the reader); logo present → title slide contains an image part (`ppt/media/`); KPI numerals equal `formatTiB(model.kpis.requiredMib, locale)`; no-perf model → layout slide text contains the IOPS-assumed note.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/export/pptx` — FAIL.
- [ ] **Step 3: Implement**; replace the Task 2 stub builder.
- [ ] **Step 4: Run** same + `npm run check:bundle-size` — PASS.
- [ ] **Step 5: Commit** `feat(web): PPTX sizing deck`.

### Task 4: Excel workbook

**Files:**
- Create: `web/src/engines/export/xlsx/builder.ts`, `web/src/engines/export/xlsx/builder.test.ts`

**Interfaces:**
- `buildXlsx(model: ExportModel, strings: ExportStrings): ArrayBuffer` — SheetJS; sheets as `excel_report.py`: Summary, Breakdown, VM Detail (every in-scope non-ignored VM, plus a "reviewed" column), Layout (all three strategies, recommended flagged, P3-R4 note), Findings (only if findings). Numbers written as numbers (not pre-formatted strings) with number formats; text cells through the formula-lead guard.

- [ ] **Step 1: Failing tests** (read back with `XLSX.read`): sheet names in order and localized; VM Detail row count = `model.vms.length` (10 000-VM synthetic model completes and keeps all rows); a VM named `=cmd|' /C calc'!A0` is stored as text starting with `'`; required capacity cells are numeric and equal the model values; no findings → no Findings sheet; empty model → valid workbook with Summary only.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/export/xlsx` — FAIL.
- [ ] **Step 3: Implement**; replace the Task 2 stub builder.
- [ ] **Step 4: Run** same + bundle gate — PASS.
- [ ] **Step 5: Commit** `feat(web): Excel sizing workbook`.

### Task 5: Export screen and logo validation

**Files:**
- Create: `web/src/engines/export/logo.ts` (+ test), `web/src/app/export/ExportView.tsx` (+ test)
- Modify: `web/src/app/AppShell.tsx` (enable Export nav), `web/src/App.tsx` (lazy view), `web/src/store/sessionStore.ts` (project name already there — ensure editable from ExportView; logo is NOT stored in the session file — ephemeral component state)

**Interfaces:**
- `validateLogo(bytes: Uint8Array, filename: string): { mime: 'image/png' | 'image/jpeg' }` — throws `LogoError(code: 'type' | 'size' | 'magic' | 'dimensions')`; limits copied verbatim from `pdf_report.py` (`_MAX_LOGO_BYTES`, PNG/JPEG magic, dimension limits read from the PNG IHDR / JPEG SOF header).
- ExportView: project name input (store), deck language select (en/fr/de/it, default UI language), logo file input with preview + remove, two buttons (PPTX, Excel) with busy state (`aria-busy`, disabled), error alert (`role="alert"`), short summary of what will be exported (VM count, findings count, recommended layout), empty state when no rows.

- [ ] **Step 1: Failing tests:** logo: SVG rejected (`type`), PNG over limit (`size`), `.png` with JPEG bytes (`magic`), oversize dimensions (`dimensions`), valid tiny PNG accepted; view: buttons disabled while busy, error alert on failure, language select defaults to current UI language, empty state without rows, project name edits update the store.
- [ ] **Step 2: Run** focused tests — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:run && npm run build && npm run check:bundle-size` — PASS.
- [ ] **Step 5: Commit** `feat(web): export screen with logo and deck language`.

### Task 6: Integration and closure

**Files:**
- Modify: `web/src/__tests__/app.integration.test.tsx`, `CHANGELOG.md`, `CLAUDE.md`

- [ ] **Step 1:** Extend the integration test: navigate to Export, generate both files through `handleExport` (the pure dispatcher, as the worker would), assert the PPTX has the expected slide count and contains the project name and the required-capacity KPI string; read the XLSX back and assert VM Detail rows = in-scope non-ignored VM count and the Summary required capacity equals `kpis.requiredMib`.
- [ ] **Step 2:** CHANGELOG (Unreleased): PPTX via pptxgenjs-plus, Excel workbook, Sankey image slide dropped, logo not persisted in session file. CLAUDE.md v12 section: export model/worker/builders paths.
- [ ] **Step 3: Full gate:** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:coverage && npm run build && npm run check:bundle-size && npm run check:supply-chain`; `.venv/bin/pytest -q`; parity green locally.
- [ ] **Step 4: Commit** `docs: v12 plan 4 closure`.
