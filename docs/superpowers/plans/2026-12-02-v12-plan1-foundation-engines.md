# v12 Plan 1 — Foundation & Sizing Engines Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the TypeScript app skeleton in `web/` and port the sizing pipeline (parse → merge → classify → DRR → calculate) as pure functions, proven equal to the Python engine on the local sample files.

**Architecture:** `web/` is a Vite + React app cloned from the vatlas skeleton. Engines under `web/src/engines/` are pure functions (no React/DOM/Zustand). Python stays untouched and acts as the oracle: two committed Python scripts export the classification rules as data (`rules.json`, committed) and golden per-VM results (`web/golden/*.json`, gitignored — derived from customer samples). A Vitest parity suite compares TS engines to the golden files and is skipped when samples are absent (CI).

**Tech Stack:** React 19, TypeScript strict, Vite 8, Tailwind v4, Vitest, Biome, SheetJS (CDN tarball pin), fflate (zip), Zod v4 (rules.json boundary).

**Spec:** `docs/superpowers/specs/2026-12-02-typescript-rewrite-design.md`

**Roadmap (later plans, written after this one lands):** Plan 2 — Upload, Review (style C), Zustand store, worker, session file. Plan 3 — Concerns + Layout (engines + screens). Plan 4 — PPTX (pptxgenjs-plus) + Excel exports. Plan 5 — Cutover: delete Python/Docker, hoist `web/` to root, Pages (app root + MkDocs `/docs/`), ADR, v12.0.0.

## Global Constraints

- Branch `feat/v12-typescript-rewrite`; release target v12.0.0. Python code under `src/store_predict` and `tests/` is NOT modified by this plan.
- Stack versions match `/Users/fjacquet/Projects/vatlas/package.json`. SheetJS only as `"xlsx": "https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz"` — never the npm `xlsx`.
- Engines are pure functions: no React/DOM/Zustand imports under `web/src/engines/`. Zod only at the rules.json boundary.
- No network calls; `fetchGuard` copied from vatlas is the first import of `main.tsx`.
- Never commit `samples/` content or anything containing clear-text VM names. `web/golden/` is gitignored.
- DRR reference data comes from `src/store_predict/data/DRR.csv` (copied to `web/src/data/DRR.csv`), never hard-coded in logic. Unknown pair → DRR 5.0; non-positive DRR → 5.0.
- Unclassified = no rule below priority 999 matched. Its DRR is the session setting `unclassifiedDrr` (default = DRR.csv `Unknown (Reducible)` = 5).
- Multi-workload VM → lowest DRR. Manual DRR (> 0) wins over everything, including storage model. PowerFlex = 2.0, PowerVault = 1.0, PowerStore = table.
- Ignored VMs are excluded from calculation totals.
- All shell commands in this repo are prefixed with `rtk`. npm scripts run with `--prefix web` from repo root (or `cd web`).
- Commit messages end with the attribution lines from the session's system reminder.

## Review Focus

1. **Duplicate VM names** (same name in two vCenters, or RVTools vs LiveOptics casing) — merge must join case-insensitively on trimmed name exactly as `merger.py` does; parity compares by row index, never by name. Pinned in Task 7.
2. **Numeric or empty VM name / OS cells** — SheetJS returns numbers or `null`; every text field is coerced with `String(v ?? '')`, numbers with NaN → 0 (provisioned/in-use) or `null` (performance). Pinned in Task 4.
3. **Optional sheets missing** (RVTools without vPartition/vDisk/vDatastore; LiveOptics without VM Disks/VM Performance) — parse must fall back, not throw. Pinned in Tasks 4 and 5.
4. **Python-only regex syntax in rules** (`(?P<`, inline `(?i)`, possessive quantifiers) — export must fail loudly instead of silently producing a different JS regex. Pinned in Task 2.
5. **Hostile zip** (path traversal names, oversize uncompressed total, no LiveOptics member) — reject with a typed error. Pinned in Task 6.

---

### Task 1: `web/` skeleton from vatlas

**Files:**
- Create: `web/package.json`, `web/vite.config.ts`, `web/vitest.config.ts`, `web/tsconfig.json`, `web/tsconfig.app.json`, `web/tsconfig.node.json`, `web/tsconfig.test.json`, `web/biome.json`, `web/index.html`, `web/src/main.tsx`, `web/src/App.tsx`, `web/src/index.css`, `web/src/privacy/fetchGuard.ts`, `web/src/privacy/fetchGuard.test.ts`, `web/src/test/setup.ts`, `web/scripts/check-supply-chain.mjs`, `web/src/App.test.tsx`
- Create: `.github/workflows/web.yml`
- Modify: `.gitignore` (add `web/node_modules/`, `web/dist/`, `web/golden/`, `web/coverage/`)

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `typecheck`, `lint` (Biome), `test:run`, `test:coverage`, `check:supply-chain`; path alias `@/` → `web/src/`.

- [ ] **Step 1: Copy config from vatlas.** Copy the vatlas files listed above, then edit: package name `store-predict`, version `12.0.0-alpha.0`; Vite `base: '/store-predict/'`; drop the PWA plugin and PWA/EOS/canary/inventory scripts; dependencies limited to react, react-dom, xlsx (tarball pin), zod, fflate, zustand, i18next stack, echarts + echarts-for-react, tailwind (UI deps used in Plan 2 — install now so the lockfile settles once). `index.css` keeps vatlas's `@theme` Midnight Executive block verbatim. `check-supply-chain.mjs` keeps the telemetry denylist and xlsx pin check, drops vatlas-specific entries.
- [ ] **Step 2: Write `App.test.tsx`:** renders `<App />` and asserts `screen.getByRole('heading', { name: 'StorePredict' })` exists. `fetchGuard.test.ts` copied unchanged from vatlas.
- [ ] **Step 3: Install and verify.**
  Run: `cd web && npm install && npm run typecheck && npx @biomejs/biome check . && npm run test:run && npm run build && npm run check:supply-chain`
  Expected: all pass; `web/dist/index.html` exists.
- [ ] **Step 4: Write `.github/workflows/web.yml`:** on push/PR touching `web/**`; one job, `defaults.run.working-directory: web`, Node 24 (same as vatlas CI), `npm ci` → `npm run typecheck` → `npx @biomejs/biome check .` → `npm run test:run` → `npm run build` → `npm run check:supply-chain`. Python `ci.yml` untouched.
- [ ] **Step 5: Commit** `chore(web): scaffold TypeScript app from vatlas skeleton`.

### Task 2: Rules exported as data

**Files:**
- Create: `scripts/export_rules.py`, `web/src/data/rules.json` (generated, committed), `web/src/data/DRR.csv`, `web/src/data/IOPS.csv` (copies of `src/store_predict/data/*.csv`)
- Create: `web/src/engines/classify/rules.ts`, `web/src/engines/classify/rules.test.ts`
- Create: `tests/test_export_rules.py`

**Interfaces:**
- Produces:
  ```ts
  // rules.json element (validated by Zod)
  interface RuleSpec { name: string; category: string; subcategory: string; priority: number;
    vmName: string[]; os: string[]; folder: string[]; matchMode: 'any' | 'all'; matchDescription: boolean }
  interface CompiledRule extends Omit<RuleSpec,'vmName'|'os'|'folder'> { vmName: RegExp[]; os: RegExp[]; folder: RegExp[] }
  export function loadRules(json: unknown): CompiledRule[]   // sorted by priority ascending, flags 'i'
  ```

- [ ] **Step 1: Write failing pytest `tests/test_export_rules.py`:**
  - `test_export_covers_all_rules`: `export_rules()` returns one dict per `build_default_rules()` entry, same order and priorities, includes the priority-999 `default` rule.
  - `test_export_rejects_python_only_syntax`: a rule whose pattern source contains `(?P<x>` raises `ValueError` naming the rule.
  - `test_patterns_are_pattern_source`: the `Windows Server (OS fallback)` entry has `os == ["windows server"]`, `matchMode == "any"`.
- [ ] **Step 2: Run** `rtk pytest tests/test_export_rules.py` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement `scripts/export_rules.py`** with `export_rules() -> list[dict]` and `main()` writing `web/src/data/rules.json` (indent 2, sorted keys). Pattern strings are `p.pattern`. Reject sources containing `(?P`, `(?i`, `(?s`, `(?x`, `*+`, `++`, `?+`, `\A`, `\Z`.
- [ ] **Step 4: Run** `rtk pytest tests/test_export_rules.py` then `.venv/bin/python scripts/export_rules.py` — Expected: PASS; `web/src/data/rules.json` written.
- [ ] **Step 5: Write failing `rules.test.ts`:** `loadRules(rulesJson)` length equals JSON length; first rule priority ≤ last; every pattern compiles; `loadRules([{...bad, priority: 'x'}])` throws ZodError.
- [ ] **Step 6: Implement `loadRules`** with a Zod schema; compile each source with `new RegExp(src, 'i')` — **no `u` flag** (`re.escape` output such as `\-`, `\#`, `\ ` is a SyntaxError under `u`). Known semantic gap: Python `\b`/`\w`/`\d` are Unicode-aware, JS (without `u`) is ASCII-only; Python `$` also matches before a trailing `\n`. Task 8 pins this with a test.
- [ ] **Step 7: Run** `cd web && npx vitest run src/engines/classify/rules.test.ts` — Expected: PASS.
- [ ] **Step 8: Commit** `feat(web): export classification rules as data`.

### Task 3: Golden oracle export

**Files:**
- Create: `scripts/export_golden.py`, `tests/test_export_golden.py`

**Interfaces:**
- Produces: `web/golden/<case>.json` (gitignored), one per case:
  ```json
  { "case": "rvtools", "inputs": ["rvtools.xlsx"],
    "vms": [{ "i": 0, "h": "<sha256(vm_name)[:12]>", "prov": 0.0, "inuse": 0.0,
              "cat": "", "sub": "", "rule": "", "conf": "rule_match|os_fallback|default",
              "drr": 5.0, "req": 0.0 }],
    "summary": { "total_vms": 0, "total_provisioned_mib": 0.0, "total_in_use_mib": 0.0,
                 "total_required_mib": 0.0, "weighted_avg_drr": 0.0,
                 "groups": [["<category>", 5.0, 0, 0.0, 0.0]] } }
  ```
  `groups` tuples are `[category, drr, vmCount, provisionedMib, requiredMib]`.
  Cases: `rvtools` (`samples/rvtools.xlsx`), `liveoptics` (`samples/live-optics.xlsx`), `liveoptics_zip` (a LiveOptics export zip), `liveoptics_dir` (a LiveOptics xlsx inside a sample subdirectory); inputs for every case are listed in the gitignored manifest `samples/golden-cases.json` (case id -> sample-relative paths), `merged` (`rvtools.xlsx` + `live-optics.xlsx` via `ingest_two_files`), `liveoptics_csv` (`main()` first writes the `VMs` sheet of `live-optics.xlsx` to `samples/golden-liveoptics.csv`, then ingests that CSV — both engines parse the same file).
  What the samples actually prove (checked 2026-12-02): `rvtools.xlsx` has vPartition + vDisk + vDatastore but no `Total disk capacity MiB` column, so the ADR-088 path is covered via the vDisk fallback; the vInfo-column branch is synthetic-only. `rvtools.xlsx` and `live-optics.xlsx` share **0** VM names, so `merged` proves concatenation and column defaults, not the join — the join is proven by Task 7 unit tests only. `liveoptics` and `liveoptics_zip` are the same dataset; `liveoptics_zip` proves extraction only.

- [ ] **Step 1: Write failing pytest** `test_golden_case_shape` building one case from a synthetic RVTools workbook written with openpyxl in `tmp_path` (3 VMs: one named `SQL01` with Windows Server, one `web01` Ubuntu, one `zzz` with empty OS). Assert: `conf` values are `rule_match`, `os_fallback`, `default`; `drr` for the `default` VM is 5.0; `h` is 12 hex chars; summary `total_vms == 3`.
- [ ] **Step 2: Run** `rtk pytest tests/test_export_golden.py` — Expected: FAIL.
- [ ] **Step 3: Implement `build_case(name, paths) -> dict` and `main()`.** Pipeline: `ingest_file` / `ingest_two_files` (zip: `extract_liveoptics_from_zip` to a temp file first); classify each row with `RuleRegistry(build_default_rules()).classify(vm_name, os_name, description, folder)` (semantic off, no ADR-080 reroute); `drr = DRRTable.from_csv(DRR_CSV_PATH).get_ratio(cat, sub)`; `calculate()` for summary, with `workload_category` = category. `main()` skips missing samples with a printed notice.
- [ ] **Step 4: Run** `rtk pytest tests/test_export_golden.py && .venv/bin/python scripts/export_golden.py` — Expected: PASS; six JSON files plus `samples/golden-liveoptics.csv`; `git status` shows none of them.
- [ ] **Step 5: Commit** `test: golden oracle export from the Python engine`.

### Task 4: Workbook reading, column resolution, RVTools parser

**Files:**
- Create: `web/src/types.ts`, `web/src/engines/parser/parseXlsx.ts` (copied from vatlas), `web/src/engines/parser/columns.ts`, `web/src/engines/parser/rvtools.ts`, `web/src/engines/parser/errors.ts`
- Test: `web/src/engines/parser/columns.test.ts`, `web/src/engines/parser/rvtools.test.ts`, `web/src/__tests__/parity.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type SourceFormat = 'rvtools' | 'liveoptics_xlsx' | 'liveoptics_csv' | 'merged'
  export interface VmRow { rowIndex: number; vmName: string; osName: string; numCpus: number; memoryMib: number;
    provisionedMib: number; inUseMib: number; datacenter: string; cluster: string; isTemplate: boolean;
    isPoweredOn: boolean; sourceFormat: SourceFormat; vmDescription: string; vmFolder: string;
    hwVersion: number; toolsStatus: string; peakIops: number | null; avgIops: number | null;
    peakThroughputMbs: number | null; avgThroughputMbs: number | null; peakLatencyMs: number | null;
    avgReadLatencyMs: number | null; avgWriteLatencyMs: number | null; iops8kEquivalent: number | null }
  export class IngestionError extends Error { constructor(message: string, readonly details?: string) }
  export function resolveColumns(headers: string[], aliases: Record<string, string[]>, required: string[]): Record<string, string | null>
  export const RVTOOLS_ALIASES, LIVEOPTICS_ALIASES, LIVEOPTICS_PERFORMANCE_ALIASES, LIVEOPTICS_VM_DISKS_ALIASES,
    RVTOOLS_VDISK_ALIASES, RVTOOLS_VPARTITION_ALIASES, RVTOOLS_VDATASTORE_ALIASES  // verbatim from columns.py
  export function parseRvtools(wb: ParsedWorkbook): VmRow[]   // rowIndex = 0 placeholder, templates kept
  ```
- Behaviour source of truth: `src/store_predict/pipeline/parsers/columns.py` and `rvtools.py` (including `_apply_guest_capacity_basis`: provisioned = max(Σ vPartition capacity, vmdk logical) else vInfo; in-use = Σ vPartition consumed when present, capped at provisioned; join by VM UUID then name).

- [ ] **Step 1: Write failing tests.**
  - `columns.test.ts`: headers `[' VM ', 'Provisioned MB', 'In Use MiB', 'OS according to the VMware Tools']` resolve `vm_name → 'VM'` (trimmed), `provisioned_mib → 'Provisioned MB'`; missing required throws `IngestionError` whose message contains `Missing required columns`.
  - `rvtools.test.ts` (synthetic workbooks built with `XLSX.utils.aoa_to_sheet`):
    `vinfo_only_uses_vinfo_capacity` (no vPartition/vDisk → provisioned 10240 stays 10240);
    `vpartition_wins_when_larger` (vInfo 10240, vPartition 2×8192 → 16384, in-use = Σ consumed);
    `in_use_capped_at_provisioned`;
    `numeric_vm_name_becomes_string` (VM cell `1234` → `vmName === '1234'`);
    `powerstate_maps_is_powered_on` (`poweredOn` → true, `poweredOff` → false);
    `missing_vinfo_throws` (`IngestionError` containing `vInfo`).
  - `parity.test.ts` (`// @vitest-environment node`): golden files read from `web/golden/<case>.json`, raw inputs from `../samples/<input>` relative to `web/` (CSV case: `samples/golden-liveoptics.csv`); each case is `it.skipIf` when its golden file or any input is missing; helper `loadCase(name)`; case `rvtools`: parsed rows (templates filtered, rowIndex reassigned 0..n-1) have the same length as golden `vms`; for each `i`, sha256(vmName).slice(0,12) === `h`, `|prov − provisionedMib| < 1e-6`, `|inuse − inUseMib| < 1e-6`.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/parser src/__tests__/parity.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `columns.ts`, `errors.ts`, `rvtools.ts` per the Python source. Text cells via `String(v ?? '').trim()` only where Python strips (join keys); numeric via `Number(v)` with NaN → 0. A temporary `ingestRows(rows)` helper in `parity.test.ts` filters templates and assigns rowIndex until Task 6 provides `ingest`.
- [ ] **Step 4: Run** the same command — Expected: PASS (rvtools parity green locally).
- [ ] **Step 5: Commit** `feat(web): RVTools parser with guest-level capacity basis`.

### Task 5: LiveOptics parsers (xlsx + csv)

**Files:**
- Create: `web/src/engines/parser/liveoptics.ts`, test `web/src/engines/parser/liveoptics.test.ts`
- Modify: `web/src/__tests__/parity.test.ts` (cases `liveoptics`, `liveoptics_dir`)

**Interfaces:**
- Produces: `export function parseLiveopticsXlsx(wb: ParsedWorkbook): VmRow[]`, `export function parseLiveopticsCsv(text: string): VmRow[]`
- Behaviour source of truth: `src/store_predict/pipeline/parsers/liveoptics.py` (VMs sheet; VM Disks per-VM sum override joined by MOB ID then name; VM Performance join incl. KB/s → MB/s and `iops_8k_equivalent`).

- [ ] **Step 1: Write failing tests:** `vm_disks_sum_overrides_vms_sheet` (VMs sheet 100 GiB, VM Disks 3 disks summing 300 GiB → 307200 MiB); `missing_vm_disks_keeps_vms_sheet`; `performance_joined_by_name` (Peak IOPS 1200 → `peakIops === 1200`, absent VM → `null`); `missing_performance_sheet_yields_nulls`; `csv_with_bom_parses` (UTF-8 BOM header `﻿VM Name,VM OS,...`); `csv_leading_zero_name_kept` (`0123` → `vmName === '0123'`); `csv_date_like_name_kept` (`2024-01-05` → `vmName === '2024-01-05'`). Byte decoding (UTF-8 / Latin-1) belongs to the caller (Task 6). Parity cases `liveoptics`, `liveoptics_dir`, `liveoptics_csv`: same assertions as Task 4.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/parser/liveoptics.test.ts src/__tests__/parity.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** CSV: parse with SheetJS in raw mode (no per-cell value inference — verify the exact option, e.g. `raw: true`, against SheetJS docs) into a `ParsedWorkbook` with one sheet named `VMs`; numeric columns converted explicitly with `Number()`; then share the xlsx VMs-sheet path.
- [ ] **Step 4: Run** same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): LiveOptics xlsx and csv parsers`.

### Task 6: Detection, zip extraction, ingest entry point

**Files:**
- Create: `web/src/engines/parser/detect.ts`, `web/src/engines/parser/zip.ts`, `web/src/engines/parser/ingest.ts`, tests alongside
- Modify: `web/src/__tests__/parity.test.ts` (case `liveoptics_zip`; replace temporary helper with `ingest`)

**Interfaces:**
- Produces:
  ```ts
  export type DetectedFormat = Exclude<SourceFormat, 'merged'>
  export function detectFormat(name: string, bytes: Uint8Array): DetectedFormat          // throws IngestionError
  export function extractLiveopticsFromZip(bytes: Uint8Array): { bytes: Uint8Array; name: string }
  export interface InputFile { name: string; bytes: Uint8Array }
  export function ingest(files: InputFile[]): VmRow[]   // 1 file, or 1 RVTools + 1 LiveOptics (merged); templates removed; rowIndex 0..n-1
  ```
- Behaviour source of truth: `ingestion.py` (`detect_format`, `ingest_file`, `ingest_two_files`), `zip_extraction.py`, `_zip_safety.py`, `validation.py`.
- Limits copied verbatim from `_zip_safety.py` and `validation.py` (member count, total uncompressed bytes, xlsx magic `PK\x03\x04`).

- [ ] **Step 1: Write failing tests:** `xlsx_with_vinfo_is_rvtools`; `xlsx_with_vms_is_liveoptics`; `csv_with_vm_name_header_is_liveoptics_csv`; `pdf_bytes_rejected` (magic mismatch → `IngestionError`); `zip_member_with_dotdot_rejected`; `zip_over_uncompressed_limit_rejected`; `zip_without_liveoptics_member_rejected`; `two_rvtools_files_rejected` (message contains `same format`); `templates_filtered_and_rowindex_contiguous`; `csv_latin1_fallback` (bytes invalid as UTF-8 decode via `TextDecoder('utf-8', { fatal: true })` failure → `latin1`). Parity case `liveoptics_zip` via `ingest([{ name, bytes }])`.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/parser src/__tests__/parity.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** with `fflate.unzipSync` after a central-directory pre-check (`fflate` `unzipSync` `filter` callback sees `originalSize` — reject before inflating). `ingest` dispatches parsers; two files go through `mergeDualSources` (Task 7) — until Task 7 lands, two-file input throws `IngestionError('merge not implemented')`.
- [ ] **Step 4: Run** same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): format detection, safe zip extraction, ingest entry point`.

### Task 7: Dual-source merge

**Files:**
- Create: `web/src/engines/parser/merge.ts`, `merge.test.ts`
- Modify: `web/src/engines/parser/ingest.ts` (wire two-file path), `parity.test.ts` (case `merged`)

**Interfaces:**
- Produces: `export function mergeDualSources(rv: VmRow[], lo: VmRow[]): VmRow[]` (all rows `sourceFormat: 'merged'`)
- Behaviour source of truth: `src/store_predict/pipeline/merger.py` (join key = trimmed lower-case name; per-column preference rules; unmatched rows from both sides kept, order as Python).

- [ ] **Step 1: Write failing tests:** `join_is_case_insensitive_and_trimmed` (`' SQL01'` ↔ `'sql01'` → one row); `unmatched_rows_kept_from_both_sides`; `performance_taken_from_liveoptics`; `duplicate_name_in_rvtools_follows_python_order` (two RVTools rows named `dup`, one LO row — assert the row count and order the Python merge produces, read from `merger.py`); parity case `merged`.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/parser/merge.test.ts src/__tests__/parity.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** per `merger.py`.
- [ ] **Step 4: Run** same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): RVTools + LiveOptics merge`.

### Task 8: Classification engine

**Files:**
- Create: `web/src/engines/classify/classify.ts`, `classify.test.ts`
- Modify: `parity.test.ts` (verdict assertions for all cases)

**Interfaces:**
- Consumes: `CompiledRule[]` from Task 2.
- Produces:
  ```ts
  export type Provenance = 'rule' | 'os_fallback' | 'unclassified'
  export interface Verdict { category: string; subcategory: string; ruleName: string; provenance: Provenance }
  export const UNCLASSIFIED: { category: 'Unknown (Reducible)'; subcategory: 'Unknown (Reducible)' }
  export function classifyVm(rules: CompiledRule[], vm: Pick<VmRow,'vmName'|'osName'|'vmDescription'|'vmFolder'>, companyPrefixes?: string[]): Verdict
  export function classifyAll(rules: CompiledRule[], vms: VmRow[]): Verdict[]
  ```
- Behaviour source of truth: `ClassificationRule.matches` and `RuleRegistry.classify` in `classification.py` (company prefix strip, then role prefix `^(?:SRV|PC)[-_.]?` strip; pass 1 without description skipping priority ≥ 900 when a description exists; pass 2 with description). Mapping: priority < 900 → `rule`; 900–998 → `os_fallback`; 999 or no match → `unclassified` with `UNCLASSIFIED` category/subcategory.

- [ ] **Step 1: Write failing tests:** `srv_prefix_stripped` (`SrvSAP02` matches the SAP rule); `word_boundary_sql` (`NotASQL` does not hit the SQL word rule); `description_fallback_only_when_opted_in`; `match_mode_all_requires_every_set`; `windows_server_without_signal_is_os_fallback` (`provenance === 'os_fallback'`, category `Virtual Machines`); `no_os_no_name_is_unclassified`; `accented_name_word_boundary` (VM names `ÉcoleSQL01` and `SQL-Bâle` against the SQL word rule — expected verdicts computed once with Python `RuleRegistry(build_default_rules()).classify(...)` and hard-coded, with a comment naming that call; if JS differs, fix with an explicit lookaround in the matcher, not by editing rules.json). Parity: for every case and every `i`, `ruleName === golden.rule`, `category === golden.cat`, `subcategory === golden.sub`, provenance maps from `golden.conf` (`rule_match→rule`, `os_fallback→os_fallback`, `default→unclassified`).
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/classify src/__tests__/parity.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** same command — Expected: PASS for all six cases.
- [ ] **Step 5: Commit** `feat(web): rules-based classification engine`.

### Task 9: DRR resolution and capacity calculation

**Files:**
- Create: `web/src/engines/sizing/drrTable.ts`, `web/src/engines/sizing/effectiveDrr.ts`, `web/src/engines/sizing/calculate.ts`, tests alongside
- Modify: `parity.test.ts` (drr, required, summary)

**Interfaces:**
- Consumes: `VmRow`, `Verdict`.
- Produces:
  ```ts
  export interface Workload { category: string; subcategory: string }
  export interface DrrTable { ratio(w: Workload): number; entries: ReadonlyArray<Workload & { ratio: number }> }
  export function parseDrrCsv(text: string): DrrTable          // ';'-separated, header skipped, junk rows dropped, trimmed; unknown pair → 5.0
  export type StorageModel = 'powerstore' | 'powerflex' | 'powervault'
  export interface SizingSettings { storageModel: StorageModel; unclassifiedDrr: number }
  export interface VmOverride { workloads?: Workload[]; drr?: number; ignored?: boolean; confirmed?: boolean }
  export function defaultSettings(table: DrrTable): SizingSettings   // powerstore, unclassifiedDrr = ratio(UNCLASSIFIED)
  export function effectiveDrr(verdict: Verdict, override: VmOverride | undefined, settings: SizingSettings, table: DrrTable): number
  export interface SizedVm { vm: VmRow; category: string; drr: number; requiredMib: number }
  export interface WorkloadGroup { category: string; drr: number; vmCount: number; provisionedMib: number; inUseMib: number; requiredMib: number }
  export interface SizingSummary { vms: SizedVm[]; groups: WorkloadGroup[]; totalVms: number; totalProvisionedMib: number;
    totalInUseMib: number; totalRequiredMib: number; weightedAvgDrr: number }
  export function calculate(vms: VmRow[], verdicts: Verdict[], overrides: ReadonlyMap<number, VmOverride>, settings: SizingSettings, table: DrrTable): SizingSummary
  ```
- `effectiveDrr` order: manual `drr > 0` → it; `powervault` → 1.0; `powerflex` → 2.0; override workloads → min of `table.ratio`; verdict `unclassified` → `settings.unclassifiedDrr`; else `table.ratio(verdict)`. Any non-positive result → 5.0.
- `calculate` skips `ignored` VMs; groups keyed by (category, drr) sorted like Python's `sorted(groups)`; `weightedAvgDrr = totalProvisioned / totalRequired` (0 when required is 0). Category for a VM = first override workload's category, else verdict category. Remaining Python summary fields (CPU/memory/IOPS stats) are added in Plan 4 when exports need them.

- [ ] **Step 1: Write failing tests:**
  `drr_csv_parses_bom_and_skips_junk` (real `web/src/data/DRR.csv`: `ratio({category:'Database',subcategory:'Oracle'}) === 5`, `ratio({category:'VDI',subcategory:'Instant Clone'}) === 1`, unknown pair → 5);
  `manual_drr_wins_over_powervault` (drr 3, powervault → 3);
  `multi_workload_takes_lowest` (Oracle 5 + DB2 1.5 → 1.5);
  `unclassified_uses_setting` (unclassifiedDrr 2.5 → 2.5);
  `os_fallback_uses_table` (Virtual Machines → 5);
  `zero_manual_drr_is_unset` (override `drr: 0` on an Oracle VM → 5, the table value);
  `ignored_vm_excluded_from_totals`;
  `groups_split_by_drr_within_category`.
  Parity: with `defaultSettings` and no overrides, per-VM `drr`/`requiredMib` within 1e-9 of golden, summary totals and `groups` equal golden (floats within 1e-6).
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/sizing src/__tests__/parity.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:coverage` — Expected: PASS; `src/engines/**` coverage ≥ 75 %; parity suite green on all six cases locally.
- [ ] **Step 5: Commit** `feat(web): DRR resolution and capacity calculation`.

### Task 10: Plan closure

**Files:**
- Modify: `CLAUDE.md` (add a short "v12 rewrite in progress" section: `web/` layout, golden/rules scripts, parity command), `CHANGELOG.md` (Unreleased: v12 foundation)

- [ ] **Step 1:** Regenerate and confirm determinism: `.venv/bin/python scripts/export_rules.py && rtk git diff --exit-code web/src/data/rules.json` — Expected: no diff.
- [ ] **Step 2:** Full gate: `rtk pytest` (Python suite untouched, still green) and `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:run && npm run build`.
- [ ] **Step 3: Commit** `docs: note v12 rewrite workflow`.
