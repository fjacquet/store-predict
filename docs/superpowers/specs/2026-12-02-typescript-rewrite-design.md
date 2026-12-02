# StorePredict — TypeScript rewrite (browser-only) — Design

**Date:** 2026-12-02
**Status:** Approved by owner 2026-12-02
**Release:** new major — v12.0.0 (current Python line ends at v11.x), built on branch `feat/v12-typescript-rewrite`

## Intent

StorePredict sizes Dell PowerStore (and PowerFlex / PowerVault) capacity from VMware exports (RVTools, LiveOptics) by classifying each VM into a workload category and applying its Data Reduction Ratio (DRR). The Python/NiceGUI implementation has become painful to run and maintain: server-side session leaks, `STORAGE_SECRET`, tab-storage expiry, locale bugs in `io_bound` report generation, a 633 MB Docker image, a semantic-router dependency chain that keeps generating CVE bumps.

The rewrite moves StorePredict onto the vatlas stack and the vatlas model: **100 % client-side, deployed to GitHub Pages, customer data never leaves the browser.** Goal in the owner's words: *easy to size, forget fast, no trace.*

The pre-sales engineer works **VM by VM, with the customer**, adjusting categories until the sizing is defensible. Sessions can span several meetings.

## Goals

- Same functional surface as today, minus what is explicitly dropped below: Upload, Scope, Review, Concerns, Layout, Compute link, Export.
- Browser-only: no backend, no telemetry, no persistence of dataset rows in browser storage. Refresh = data gone.
- Session continuity across meetings via an explicit **save/restore session file** that the user downloads and re-uploads.
- Classification that is honest: rules or "Unclassified", never a confident-looking guess.
- Review UI built around VM-by-VM triage ordered by capacity impact, with the chosen visual style (below).
- Sizing parity with the Python engine for everything that is not deliberately changed.

## Non-goals

- PDF export (dropped; PPTX is the customer deliverable).
- Semantic / embedding classification tier (dropped — see Classification).
- Size-based reroute of large unknown VMs (ADR-080, dropped).
- Shared package with vatlas (premature coupling).
- Multi-user, accounts, server-side storage.

## Anti-goals (failure even if it "works")

- Any byte of a customer workbook leaves the browser (fetch/XHR/WS/beacon) — guarded as in vatlas.
- A VM gets a workload category the tool cannot justify (no rule, no human decision).
- A displayed DRR differs from the DRR used in the calculation.
- Dataset rows land in `localStorage` / `sessionStorage` / IndexedDB.

## Constraints

- **Stack (match vatlas):** React 19 · TypeScript strict · Vite 8 · Tailwind v4 · Zustand 5 · react-i18next (EN/FR/DE/IT, FR primary, key-parity test) · Zod v4 at parser boundary only · SheetJS from the CDN tarball pin (never the npm `xlsx`) · ECharts via `echarts/core` + SVG renderer, single `Chart.tsx` import site · Biome · Vitest + Testing Library.
- **PPTX:** `pptxgenjs-plus` (active fork, v4.3.x) instead of `pptxgenjs`; add it to the supply-chain allowlist.
- **Architecture rules (from vatlas, binding):** engines are pure functions (no React/DOM/Zustand); Zustand holds inputs only (parsed rows, user overrides, settings); one `useMemo` bridge hook derives everything; parsing runs in a Web Worker and is the only `xlsx` import site.
- **Deploy:** GitHub Pages. The MkDocs site already publishes to Pages from this repo; both must ship in one Pages artifact (see Deployment).
- **Data:** `DRR.csv` and `IOPS.csv` remain reference data (bundled at build time, not hard-coded in logic). Sample files in `samples/` are real customer data and are gitignored — never commit them or anything derived from them with VM names in clear.

## Approaches considered

1. **New repo cloned from the vatlas skeleton.** Cleanest start; two repos during transition; Python repo archived at parity.
2. **Rewrite inside this repo. ← chosen by the owner.** Keeps history, issues and the 89 ADRs in one place. Cost: Python and TypeScript coexist until cutover, CI runs both.
3. **Shared package with vatlas.** Rejected: couples two release cycles before the shared surface is known.

## Design

### Repository layout during transition (builder's call, proposed)

- TypeScript app lives in `web/` (own `package.json`, `vite.config.ts`, `tsconfig*`, `biome.json`) until parity.
- Python (`src/store_predict`, `tests/`) stays untouched and remains the reference oracle.
- **Cutover:** delete Python, Docker, chunk-upload, `pyproject.toml`; hoist `web/` to repo root; update CLAUDE.md, README, CI. New ADR records the rewrite and supersedes Python-specific ADRs (080, 082–087 etc.).

### Pipeline (pure engines)

1. **Parsers** (worker): RVTools `.xlsx` (vInfo, plus vPartition/vDisk for the vSAN guest-capacity sizing of ADR-088), LiveOptics `.xlsx` / `.csv` / `.zip` bundle (VMs, VM disks, VM performance). Zip handled with a small zip lib and the same safety limits as `_zip_safety.py` (member count, total uncompressed size, path sanitisation). Format detection by content, not extension. Server-side validation (`validation.py` magic bytes) becomes the in-worker equivalent.
2. **Merge**: best-of-both merge of RVTools + LiveOptics when both are loaded (port `merger.py`).
3. **Classification**: see below.
4. **Calculation**: per-VM `required = provisioned / DRR`, workload subtotals, totals; storage model selector (PowerStore = DRR.csv, PowerFlex = flat 2.0, PowerVault = flat 1.0); multi-workload VM uses the **lowest** DRR among its selected workloads.
5. **Health checks** (Concerns): port all checks in `health_checks.py` (missing OS/CPU/RAM, zero provisioned, powered-off ratio, unknown ratio, large unknown VMs, IOPS budget, no cluster, HW version per cluster, small-cluster HA, tools status).
6. **Layout**: port `layout_engine.py` (multi-dimensional best-fit-decreasing datastore placement, three strategies, `PlacementConstraints`, IOPS defaults from `IOPS.csv`).

### Classification (re-challenged)

Measured on the sample files (2026-12-02): rules matched 170 / 594 VMs; the semantic tier labelled **every** remaining VM (never abstains) with scores bunched at 0.66–0.79, and spot checks showed mostly noise (generic Windows servers → "Web Servers / Content included" ×180, an ESXi VM → "Citrix Linked Clone"). It produces confident-looking guesses — the opposite of a defensible number. ADR-080's reroute silently turned "unknown" into "File, DRR 2" based on size alone.

New model:

- **Tier 1 — application rules**: port the override rule registry (`build_override_rules`, company/role prefix stripping, word-boundary vs substring patterns, VM name + OS + description + folder inputs) as data + pure matcher. Each verdict carries the rule name (provenance shown in the UI).
- **Tier 2 — OS-fallback rules (owner decision: re-enabled)**: port the OS-fallback rules from `build_default_rules` (priority 900–949 band, `pipeline/classification.py` ~L960–1011: Windows Server → Virtual Machines DRR 5, Linux/ESXi → Virtual Machines, Windows 10/11 → VDI Linked Clone, etc.). Today they are dead code (the upload path only uses `build_override_rules`; the semantic tier covered these VMs). Provenance is labelled distinctly ("OS fallback") so the SE can see which verdicts rest on OS alone.
- **Otherwise — `Unclassified`**: explicit state, rendered in gold. Uses one **session-level "Unclassified DRR"**, visible in the KPI strip and in the PPTX ("Unclassified <n> TiB @ 2.5:1, agreed with customer"). Default comes from the `Unknown (Reducible)` row of DRR.csv.
- **Human override**: any VM can be reassigned (one or several workloads) in Review; overrides are user inputs stored in Zustand and in the session file. Provenance becomes "manual".
- **Manual DRR per VM (kept, Claude's call):** a typed DRR on a VM wins over its workload DRR(s), including the multi-workload lowest-DRR rule. Displayed DRR = used DRR.
- **Ignore VM (kept, Claude's call):** excluded VMs drop out of totals, subtotals, layout and health checks; still listed (greyed) in Review and in the session file.
- **Confirmed state (owner decision):** each VM row has a confirm control (✓). A VM counts as *reviewed* only when confirmed or manually changed (workload, DRR, ignore). Rule verdicts alone do **not** count. Confirmed flags are user inputs, stored in Zustand and in the session file.
- Dropped: semantic tier, self-learning, size reroute.

### Review UI (core screen)

- Table of VMs sorted by provisioned capacity descending, virtualized (TanStack Table + Virtual, as vatlas).
- **Visual style "C" (chosen):** Midnight Executive palette from vatlas; gradient page background, raised glassy cards with soft shadows; **each row shaded as a horizontal bar proportional to its capacity** (navy for classified, gold for Unclassified).
- KPI strip: Provisioned, Required (effective DRR), Unclassified TiB @ agreed DRR, **% of capacity reviewed** (progress bar; reviewed = confirmed or manually changed, starts at 0 %).
- Per-row controls: workload picker, manual DRR, ignore toggle, confirm ✓.
- Inline workload picker per row; filters by scope (datacenter/cluster — today's Scope page may fold into Review as a filter; builder's call), provenance (rule / manual / unclassified), OS, category.
- Light mode must stay readable (shading opacity tuned per theme).
- Mockup: `.superpowers/brainstorm/*/content/review-shading.html` option C.

### Other screens

- **Upload**: one or two files (RVTools and/or LiveOptics), or a session file to restore.
- **Concerns**: health-check findings; CSV export (PDF variant dropped).
- **Layout**: three placement strategies side by side, datastore size presets 2–64 TiB.
- **Compute**: link to PreSizion (unchanged).
- **Export**: PPTX deck (port today's slides: title with optional customer logo, exec summary, DRR story, workload mix, recommendation, breakdown table, layout strategies, findings, charts) and Excel workbook (SheetJS; port `excel_report.py` sheets: summary, breakdown, VM detail, layout, findings).

### Session file

- Download: a single file (zip or JSON — builder's call) containing parsed rows, overrides, Unclassified DRR, storage model, scope, layout constraints, project name, schema version. Restore validates with Zod and refuses unknown schema versions.
- Contains customer data by nature; it lives only where the user saves it. Nothing is written to browser storage. Python session archives (`session_archive.py`, schema v1) do **not** need to be importable (builder may decide otherwise if trivial).

### i18n

EN/FR/DE/IT ported from the YAML locales into vatlas's JSON namespace layout; key-parity test. FR primary.

### Deployment

- **Before cutover:** Pages keeps serving MkDocs only, as today. The TS app is developed and verified locally (`npm run dev` / `vite preview`); it is not published while users still run the Python version.
- **At cutover (Claude's call):** one GitHub Actions Pages workflow builds the app (root) and MkDocs (under `/docs/`) into a single artifact. Vite `base` = `/store-predict/`. Old doc URLs get redirect stubs to `/docs/...`.
- CI: typecheck → Biome → Vitest (engines coverage gate ≥ 75 %) → build → supply-chain check → bundle-size check. Python CI kept until cutover, then removed.
- Docker image and release SBOM pipeline retired at cutover.

## Verification / parity

- A local script runs the Python engine on the sample files and writes golden per-VM results (provisioned, rule verdict, DRR, required) with VM names hashed (`hash_name`). Golden files are **not committed** if they contain any clear-text customer data.
- Golden classification is produced by Python with the override rules **plus** the OS-fallback rules (registry built from both), semantic tier disabled, ADR-080 reroute disabled — i.e. the behaviour the TS engine must reproduce.
- TS engines must match golden results on: parsing (VM count, capacity per VM including ADR-088 vSAN sizing), rule verdicts, calculation, health checks, layout proposals. Note that the large-unknown health check and the layout IOPS defaults depend on classification, so their golden values come from the same reroute-free run.
- Committed tests use synthetic fixtures (vatlas pattern).

## Decided by the owner

- Stack = vatlas; browser-only; GitHub Pages.
- Rewrite in this repo (approach 2).
- Drop PDF; PPTX via pptxgenjs-plus.
- Drop semantic tier; drop ADR-080 reroute.
- Review is VM by VM; visual style C.
- Keep all features and links (Concerns, Layout, Compute link); keep session save/restore as file.
- Re-enable OS-fallback rules (generic Windows/Linux → Virtual Machines DRR 5).
- "Reviewed" = confirmed or manually changed; confirm control per row.

## Calls made by Claude (correct if wrong)

- Unclassified handled by one session-level agreed DRR, default from DRR.csv `Unknown (Reducible)`.
- Review sorted by capacity descending, with "% capacity reviewed" progress.
- Manual DRR per VM and ignore-VM kept; manual DRR wins over workload DRR.
- TS app in `web/` until cutover; app not published before parity; at cutover MkDocs moves to `/docs/` with redirects.
- Python session archives not importable.

## Left to the builder

Zip library choice, session file format, component breakdown, whether Scope is a page or a Review filter, phase ordering, chart selection per screen.
