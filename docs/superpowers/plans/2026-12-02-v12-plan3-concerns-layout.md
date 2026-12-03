# v12 Plan 3 — Concerns & Layout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Port the health-check (Concerns) and datastore-placement (Layout) engines from Python to pure TypeScript, proven against the Python oracle, and ship the Concerns and Layout screens (with concerns CSV export).

**Architecture:** Same pattern as Plans 1–2. Python `scripts/export_golden.py` gains health + layout golden output (no VM names). Pure engines under `web/src/engines/{health,layout}/`. Screens read the single `useSizingView()` view (extended with `health` and `proposals`), store holds the new input `layoutConstraints` (saved in the session file).

**Tech Stack:** unchanged (React 19, TS strict, Zustand, i18next, Zod, Vitest, Biome).

**Spec:** `docs/superpowers/specs/2026-12-02-typescript-rewrite-design.md`

## Global Constraints

- Branch `feat/v12-typescript-rewrite`. Python under `src/store_predict` untouched; `scripts/` and `tests/test_export_*.py` may change.
- Engines pure (no React/DOM/Zustand); behaviour source of truth = `src/store_predict/pipeline/health_checks.py`, `layout_models.py`, `layout_engine.py`, `services/concerns_export.py` (`generate_concerns_csv` only; PDF dropped), and `_recommend_strategy` in `src/store_predict/ui/pages/layout_page.py` (moves into the engine).
- Thresholds/constants copied verbatim from Python (`_POWERED_OFF_RATIO_THRESHOLD = 0.30`, `_UNKNOWN_RATIO_THRESHOLD = 0.25`, `_LARGE_VM_THRESHOLD_MIB = 1 TiB`, `_IOPS_BUDGET_PER_DS = 100000`, `_OLD_HW_VERSION = 17`, `_VERY_OLD_HW_VERSION = 14`; `PlacementConstraints` defaults 4 TiB / 25 VMs / 100000 IOPS / 15 % / 20 %). IOPS defaults from `web/src/data/IOPS.csv` (copy of Python's), not hard-coded.
- "Unknown" in Python ⇔ TS display category `Unknown (Reducible)` (Unclassified without override workloads).
- Health checks run on in-scope VMs (Python used the scope-filtered session data); ignored VMs excluded (they are out of the sizing).
- Golden files carry no VM names (counts, ids, clusters only). Cluster names ARE customer data → golden stores `sha256(cluster)[:12]`, never clear text.
- UI rules from Plan 2 hold: i18n in en/fr/de/it with key parity, no `vi.mock`/`vi.spyOn`, `useMemo` only in `useSizingView.ts`, style C look, a11y (roles, labels, focus).
- Shell commands prefixed with `rtk` where possible; Biome via `npx @biomejs/biome check .` in `web/`; Python via `.venv/bin/python`.
- Commit messages end with the attribution lines from the session's system reminder.

## Review Focus

1. **Empty or all-ignored scope** — Concerns shows "no data", Layout shows three empty proposals without crashing. Pinned in Tasks 2 and 3.
2. **VM larger than the max datastore** — counted as `oversized_vm_count`, placed alone, not dropped. Pinned in Task 3.
3. **No performance data** — layout applies IOPS defaults from IOPS.csv (Python REQ-014); with performance data it does not. Pinned in Task 3.
4. **Constraint input garbage** (0 VMs per DS, negative %, % ≥ 100) — rejected in the UI, engine guards division by zero. Pinned in Tasks 3 and 5.
5. **CSV injection in concerns export** (cluster or VM names starting with `=`, `+`, `-`, `@`) — escaped like Python's `safe_excel_cell`. Pinned in Task 4.

---

### Task 1: Golden oracle for health and layout

**Files:**
- Modify: `scripts/export_golden.py`, `tests/test_export_golden.py`

**Interfaces:**
- Produces in each golden case JSON:
  ```json
  "health": { "total_vms_checked": 0, "findings": [{ "check_id": "", "severity": "", "affected_count": 0, "cluster_h": "<sha256(cluster)[:12] or ''>" }] },
  "layout": [{ "strategy": "consolidation", "ds_count": 0, "vm_counts": [0], "used_mib": [0.0],
               "metrics": { "<every LayoutMetrics field>": 0 } }],
  "recommended": "uniform"
  ```
- Health input: build the DataFrame the way the Concerns page saw it — the ingested df with `workload_category` = golden `cat`, plus `is_powered_on`, `is_template`, `hw_version`, `tools_status` already present. Layout input: the golden `calculate()` summary with `PlacementConstraints()` defaults. `recommended` = Python `_recommend_strategy(proposals)` (import from the page module is not allowed; copy its 15 lines into the script with a comment naming the source).

- [ ] **Step 1: Failing pytest** `test_golden_case_has_health_and_layout` on the existing synthetic workbook: `health.findings` is a list, each item has exactly the 4 keys, no key contains a VM name from the synthetic input; `layout` has 3 strategies in order consolidation/performance/uniform; `recommended` in that set.
- [ ] **Step 2: Run** `.venv/bin/pytest tests/test_export_golden.py` — FAIL.
- [ ] **Step 3: Implement**; regenerate golden locally (`.venv/bin/python scripts/export_golden.py`).
- [ ] **Step 4: Run** pytest — PASS; existing TS parity suite still green (`cd web && npx vitest run src/__tests__/parity.test.ts`).
- [ ] **Step 5: Commit** `test: health and layout golden output`.

### Task 2: Health-check engine

**Files:**
- Create: `web/src/engines/health/healthChecks.ts`, `web/src/engines/health/healthChecks.test.ts`
- Modify: `web/src/__tests__/parity.test.ts`

**Interfaces:**
- ```ts
  export type Severity = 'critical' | 'warning' | 'info'
  export interface HealthFinding { checkId: string; severity: Severity; titleKey: string; detailKey: string;
    affectedCount: number; affectedVms: string[] /* max 5, display only */; cluster: string; remediationKey: string }
  export interface HealthResult { findings: HealthFinding[]; totalVmsChecked: number; hasData: boolean }
  export function runHealthChecks(vms: VmRow[], categoryOf: (rowIndex: number) => string, peakIopsOf?: (rowIndex: number) => number): HealthResult
  ```
- Port all 12 checks in Python order. i18n keys keep Python's `health.<check>.title|detail` names (moved to a `concerns` namespace in Task 4); Python's English `remediation` hints become i18n keys `concerns:remediation.<check>`.
- `categoryOf` returns the display category (Task 1 of Plan 2) so user overrides affect the unknown-ratio and large-unknown checks.

- [ ] **Step 1: Failing tests:** one unit test per check with a minimal synthetic `VmRow[]` crossing and not crossing its threshold (e.g. `powered_off_ratio_over_30pct_is_info`, `unknown_ratio_over_25pct_is_warning`, `large_unknown_over_1tib`, `hw_version_below_14_is_critical_per_cluster`, `small_cluster_ha`, `tools_status`, `iops_budget_exceeded`); `empty_input_has_no_data`; `affected_vms_capped_at_5`. Parity: for each golden case, findings (checkId, severity, affectedCount, sha256(cluster)[:12]) equal golden in order, and `totalVmsChecked` equal.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/health src/__tests__/parity.test.ts` — FAIL.
- [ ] **Step 3: Implement** per `health_checks.py`.
- [ ] **Step 4: Run** same — PASS.
- [ ] **Step 5: Commit** `feat(web): health-check engine`.

### Task 3: Layout engine

**Files:**
- Create: `web/src/engines/layout/{models.ts,iops.ts,layout.ts,recommend.ts}`, tests alongside, `web/src/data/IOPS.csv`
- Modify: `web/src/__tests__/parity.test.ts`

**Interfaces:**
- ```ts
  export interface PlacementConstraints { maxDsCapacityMib: number; maxVmsPerDs: number; iopsBudgetPerDs: number; snapshotReservePct: number; growthMarginPct: number }
  export const DEFAULT_CONSTRAINTS: PlacementConstraints   // 4 TiB, 25, 100000, 15, 20
  export function usableCapacityMib(c: PlacementConstraints): number
  export interface DatastoreRec { name: string; rawCapacityMib: number; usableCapacityMib: number; vmRowIndexes: number[];
    usedCapacityMib: number; utilizationPct: number; totalIops: number; vmCount: number; workloadTypes: string[] }
  export interface LayoutMetrics { /* every Python LayoutMetrics field, camelCase */ }
  export type Strategy = 'consolidation' | 'performance' | 'uniform'
  export interface LayoutProposal { strategy: Strategy; datastores: DatastoreRec[]; metrics: LayoutMetrics }
  export function parseIopsCsv(text: string): Map<string, number>
  export function generateAllProposals(summary: SizingSummary, iops: Map<string, number>, c?: PlacementConstraints): LayoutProposal[]
  export function recommendStrategy(proposals: LayoutProposal[]): Strategy
  export function validateConstraints(c: PlacementConstraints): PlacementConstraints | null  // null when any field invalid
  ```
- Behaviour per `layout_engine.py` (BFD placement, HOT/WARM/COLD tiers, mission-critical detection, isolation, uniform strategy, metrics incl. snapshot granularity rating, oversized count). IOPS lookup key = `"<category>/<subcategory>"` as in IOPS.csv, fallback `_DEFAULT_IOPS_FALLBACK` from `layout_models.py`.

- [ ] **Step 1: Failing tests:** `usable_capacity_applies_reserve_and_growth` (4 TiB × 0.85 × 0.8); `oversized_vm_placed_alone_and_counted`; `default_iops_applied_only_without_perf_data`; `max_vms_per_ds_respected`; `empty_summary_gives_three_empty_proposals`; `recommend_single_category_is_consolidation`; `recommend_high_isolation_is_performance`; `validate_constraints_rejects_zero_vms_and_pct_ge_100`. Parity per case and strategy: ds_count, vm_counts, used_mib (1e-6), every metric (1e-6), recommended.
- [ ] **Step 2: Run** `cd web && npx vitest run src/engines/layout src/__tests__/parity.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** same — PASS.
- [ ] **Step 5: Commit** `feat(web): datastore layout engine`.

### Task 4: Concerns screen and CSV export

**Files:**
- Create: `web/src/engines/health/concernsCsv.ts` (+ test), `web/src/app/concerns/ConcernsView.tsx` (+ test), `web/src/i18n/locales/{en,fr,de,it}/concerns.json`
- Modify: `web/src/hooks/useSizingView.ts` (add `health: HealthResult` to the view, computed in the existing second memo), `web/src/app/AppShell.tsx` (enable the Concerns nav item), `web/src/App.tsx` (lazy route)

**Interfaces:**
- `concernsCsv(result: HealthResult, t: (key: string, opts?: object) => string): string` — columns as `generate_concerns_csv` (severity, check, title, detail, affected count, cluster, sample VMs, remediation), localized via `t`; every cell passes a `safeCsvCell` that prefixes `'` to values starting with `= + - @` or tab/CR (Review Focus 5) and RFC-4180 quoting.
- ConcernsView: summary counters (critical / warning / info) as style C cards; findings list grouped by severity, each with title, detail (interpolated count), cluster, sample VMs (text), remediation; "Download CSV" (Blob download, same pattern as SessionButtons, filename `storepredict-concerns-<project>-<YYYYMMDD>.csv`); empty state when `hasData` false.

- [ ] **Step 1: Failing tests:** csv escapes `=SUM(1)` → `'=SUM(1)`, quotes commas and quotes; csv header localized (`fr`); ConcernsView renders counts and groups for a synthetic result, empty state for no data, CSV button present; useSizingView exposes `health` reacting to an override (unknown-ratio changes).
- [ ] **Step 2: Run** focused tests — FAIL.
- [ ] **Step 3: Implement**; port wording from Python `health:` yaml keys (en/fr/de/it) into `concerns.json`.
- [ ] **Step 4: Run** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:run` — PASS.
- [ ] **Step 5: Commit** `feat(web): concerns screen and CSV export`.

### Task 5: Layout screen and constraints in the session

**Files:**
- Create: `web/src/app/layout/{LayoutView.tsx,ConstraintsPanel.tsx,StrategyComparison.tsx,DatastoreTable.tsx}` (+ tests), `web/src/i18n/locales/{en,fr,de,it}/layout.json`
- Modify: `web/src/store/sessionStore.ts` (input `layoutConstraints: PlacementConstraints`, action `setLayoutConstraints(patch)`; reset → defaults; `loadRows` keeps them), `web/src/hooks/useSizingView.ts` (add `proposals`, `recommended`), `web/src/engines/session/sessionFile.ts` (optional `layoutConstraints` in v1 schema — absent → defaults, validated by `validateConstraints`), `web/src/app/AppShell.tsx`, `web/src/App.tsx`

**Interfaces:**
- ConstraintsPanel: DS size preset buttons 2/4/8/16/32/64 TiB (fieldset + aria-pressed), number inputs for max VMs per DS (1–500), IOPS budget (> 0), snapshot reserve % and growth margin % (0 ≤ x < 100); invalid input → aria-invalid, no store change.
- StrategyComparison: one column per strategy, rows = key metrics (DS count, raw/usable/used TiB, avg/min/max utilization, avg/max VM density, IOPS headroom, isolation score, snapshot granularity, oversized VMs), recommended column highlighted with a badge.
- DatastoreTable: per selected strategy (tabs with `role="tablist"`), one row per datastore: name, VM count, used/usable TiB, utilization bar (style C shading), IOPS, workload types; expandable VM list (names as text).

- [ ] **Step 1: Failing tests:** preset 8 TiB sets `maxDsCapacityMib` = 8 × 1024²; invalid inputs rejected; comparison highlights `recommended`; tabs switch the datastore table; session round-trip keeps `layoutConstraints`; a v1 session file without `layoutConstraints` restores with defaults.
- [ ] **Step 2: Run** focused tests — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** full gate `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:run && npm run build && npm run check:bundle-size` — PASS.
- [ ] **Step 5: Commit** `feat(web): layout screen and constraints`.

### Task 6: Integration and closure

**Files:**
- Modify: `web/src/__tests__/app.integration.test.tsx`, `CHANGELOG.md`, `CLAUDE.md` (v12 section: health/layout engine paths)

- [ ] **Step 1:** Extend the integration test: after loading the synthetic workbook, navigate to Concerns (counts shown, CSV text contains a localized header), then Layout (three strategies, a recommended badge, changing the DS preset changes the DS count), then save + restore keeps the chosen preset.
- [ ] **Step 2: Full gate:** `cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:coverage && npm run build && npm run check:bundle-size && npm run check:supply-chain`; `.venv/bin/pytest -q`; parity suite green locally (now including health + layout).
- [ ] **Step 3: Commit** `docs: v12 plan 3 closure`.
