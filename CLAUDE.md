# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

StorePredict is a browser-only web app for pre-sales engineers. It analyzes VMware workload exports (RVTools .xlsx, LiveOptics .xlsx/.csv/.zip) to predict Data Reduction Ratios (DRR) on Dell PowerStore arrays. Users upload a file, review auto-classified VMs one by one, adjust workloads, and export a PPTX deck and XLSX workbook. Live at <https://fjacquet.github.io/store-predict/> (docs under `/docs/`). Version 12; the Python/NiceGUI app was removed (ADR-089).

## Tech Stack

- **UI:** React 19, TypeScript strict, Vite, Tailwind v4, Zustand, react-i18next
- **Data:** SheetJS (worker only), fflate, Zod at the parser boundary
- **Charts/Export:** ECharts (SVG), pptxgenjs-plus, SheetJS
- **Testing:** Vitest + Testing Library (engines coverage gate >= 75 %)
- **Lint/Format:** Biome
- **Hosting:** GitHub Pages (app at root, MkDocs under `/docs/`)

## CRITICAL: Always use RTK prefix

**All shell commands MUST be prefixed with `rtk`** for token optimization. This applies to ALL agents, subagents, and executors, no exceptions.

```bash
# Correct
rtk git status
rtk npm run test:run

# Wrong (never use bare commands)
git status
npm run test:run
```

Even in command chains: `rtk git add file && rtk git commit -m "msg"`

## Commands

```bash
npm ci
npm run dev                  # Run the app
npm run typecheck
npx @biomejs/biome check .   # Lint + format check
npm run test:run             # Tests
npm run test:coverage        # Tests with the engines coverage gate
npm run build
npm run check:bundle-size
npm run check:supply-chain

# Docs only (not part of the gate)
uvx --with-requirements docs/requirements.txt mkdocs build --strict
```

Full gate: `npm run typecheck && npx @biomejs/biome check . && npm run test:coverage && npm run build && npm run check:bundle-size && npm run check:supply-chain`.

## Architecture

### Pipeline

1. **Ingestion**: parse uploads in a Web Worker, detect format by content, merge RVTools + LiveOptics.
2. **Classification**: rules on VM name, OS, description and folder; OS-fallback rules; otherwise `Unclassified`.
3. **Calculation**: `Required Capacity = Provisioned / DRR`.

### Layout

- `src/engines/`: pure engines, no React/DOM/Zustand imports.
  - `parser/` (parsers, zip, merge), `classify/` (rules + Python->JS regex translation), `sizing/` (DRR table, effective DRR, calculate).
  - `health/`: `healthChecks.ts` and localized concerns CSV `concernsCsv.ts`; UI in `src/app/concerns/`.
  - `layout/`: placement (`layout.ts`), IOPS defaults (`iops.ts`), recommendation and constraint validation (`models.ts`); UI in `src/app/layout/`.
  - `session/sessionFile.ts`: `serializeSession`/`parseSession` (zod); UI in `src/app/SessionButtons.tsx`.
  - `export/`: `model.ts` (ExportModel from the same view the screens use), `pptx/` (pptxgenjs-plus, import confined here), `xlsx/`; labels pre-translated via `src/app/export/exportStrings.ts`.
- `src/store/sessionStore.ts`: Zustand store (rows, overrides, settings, scope, view); `loadRows`/`restoreSession` replace everything.
- `src/hooks/useSizingView.ts`: the only `useMemo`; derives verdicts, in-scope rows, summary and KPIs from store inputs. `useIngest` and `useExport` drive the workers.
- `src/worker/`: `parser.worker.ts` (the only SheetJS importer, with `export.worker.ts`), pure `handleParse.ts` and `handleExport.ts`.
- `src/data/`: `rules.json`, `DRR.csv`, `IOPS.csv`, hand-edited source of truth (reference data, not hardcoded in logic).

### Privacy rules

- Customer data never leaves the browser. `src/privacy/fetchGuard.ts` blocks network calls; the CSP in `index.html` keeps `connect-src 'self'`.
- Only `storepredict-theme` and `storepredict-lang` may be written to `localStorage`. Never persist dataset rows (no localStorage, sessionStorage or IndexedDB).
- The session is saved only as a user-downloaded JSON file. The customer logo is not persisted.

### Key Data Formats

- **RVTools .xlsx:** vInfo tab (plus vPartition/vDisk for guest-level capacity, ADR-088).
- **LiveOptics .xlsx/.csv/.zip:** VMs, VM disks, VM performance.
- **DRR reference:** `src/data/DRR.csv`, semicolon-delimited: Workload Category, Application/Use case, Data Reduction Ratio.

### Multi-Workload DRR

A VM with several workloads uses the **lowest (most conservative)** DRR; a typed manual DRR wins over all. Pre-sales needs defensible sizing numbers.

### Documentation

- MkDocs site in `docs/` (Material theme, Mermaid via `pymdownx.superfences`); deployed with the app by `.github/workflows/pages.yml`.
- `CHANGELOG.md` at the root, symlinked as `docs/changelog.md`.
- ADRs in `docs/adr/`: add `docs/adr/{NNN}-slug.md` and update `docs/adr/index.md`. Latest is 089.
- Planning docs live in `.planning/` and `docs/superpowers/`.

## Conventions

- All user-facing strings go through react-i18next. Four locales (`en`, `fr`, `de`, `it`), French primary. JSON in `src/i18n/locales/<lang>/*.json`; the key-parity test (`src/i18n/keyParity.test.ts`) fails on a missing key.
- `useMemo` only in `src/hooks/useSizingView.ts` (enforced by `src/hooks/noUseMemo.test.ts`).
- Engines stay pure; SheetJS is imported only in the parser/export workers.
- `samples/` holds real customer data and is gitignored: never open it in docs, never commit it or anything derived from it.
- Tests use real objects and synthetic fixtures; never `vi.mock`.

---

# RTK (Rust Token Killer) - Token-Optimized Commands

## Golden Rule

**Always prefix commands with `rtk`**. If RTK has a dedicated filter, it uses it. If not, it passes through unchanged. This means RTK is always safe to use.

**Important**: Even in command chains with `&&`, use `rtk`:

```bash
# ❌ Wrong
git add . && git commit -m "msg" && git push

# ✅ Correct
rtk git add . && rtk git commit -m "msg" && rtk git push
```

## RTK Commands by Workflow

### Build & Compile (80-90% savings)

```bash
rtk cargo build         # Cargo build output
rtk cargo check         # Cargo check output
rtk cargo clippy        # Clippy warnings grouped by file (80%)
rtk tsc                 # TypeScript errors grouped by file/code (83%)
rtk lint                # ESLint/Biome violations grouped (84%)
rtk prettier --check    # Files needing format only (70%)
rtk next build          # Next.js build with route metrics (87%)
```

### Test (90-99% savings)

```bash
rtk cargo test          # Cargo test failures only (90%)
rtk vitest run          # Vitest failures only (99.5%)
rtk playwright test     # Playwright failures only (94%)
rtk test <cmd>          # Generic test wrapper - failures only
```

### Git (59-80% savings)

```bash
rtk git status          # Compact status
rtk git log             # Compact log (works with all git flags)
rtk git diff            # Compact diff (80%)
rtk git show            # Compact show (80%)
rtk git add             # Ultra-compact confirmations (59%)
rtk git commit          # Ultra-compact confirmations (59%)
rtk git push            # Ultra-compact confirmations
rtk git pull            # Ultra-compact confirmations
rtk git branch          # Compact branch list
rtk git fetch           # Compact fetch
rtk git stash           # Compact stash
rtk git worktree        # Compact worktree
```

Note: Git passthrough works for ALL subcommands, even those not explicitly listed.

### GitHub (26-87% savings)

```bash
rtk gh pr view <num>    # Compact PR view (87%)
rtk gh pr checks        # Compact PR checks (79%)
rtk gh run list         # Compact workflow runs (82%)
rtk gh issue list       # Compact issue list (80%)
rtk gh api              # Compact API responses (26%)
```

### JavaScript/TypeScript Tooling (70-90% savings)

```bash
rtk pnpm list           # Compact dependency tree (70%)
rtk pnpm outdated       # Compact outdated packages (80%)
rtk pnpm install        # Compact install output (90%)
rtk npm run <script>    # Compact npm script output
rtk npx <cmd>           # Compact npx command output
rtk prisma              # Prisma without ASCII art (88%)
```

### Files & Search (60-75% savings)

```bash
rtk ls <path>           # Tree format, compact (65%)
rtk read <file>         # Code reading with filtering (60%)
rtk grep <pattern>      # Search grouped by file (75%)
rtk find <pattern>      # Find grouped by directory (70%)
```

### Analysis & Debug (70-90% savings)

```bash
rtk err <cmd>           # Filter errors only from any command
rtk log <file>          # Deduplicated logs with counts
rtk json <file>         # JSON structure without values
rtk deps                # Dependency overview
rtk env                 # Environment variables compact
rtk summary <cmd>       # Smart summary of command output
rtk diff                # Ultra-compact diffs
```

### Infrastructure (85% savings)

```bash
rtk docker ps           # Compact container list
rtk docker images       # Compact image list
rtk docker logs <c>     # Deduplicated logs
rtk kubectl get         # Compact resource list
rtk kubectl logs        # Deduplicated pod logs
```

### Network (65-70% savings)

```bash
rtk curl <url>          # Compact HTTP responses (70%)
rtk wget <url>          # Compact download output (65%)
```

### Meta Commands

```bash
rtk gain                # View token savings statistics
rtk gain --history      # View command history with savings
rtk discover            # Analyze Claude Code sessions for missed RTK usage
rtk proxy <cmd>         # Run command without filtering (for debugging)
rtk init                # Add RTK instructions to CLAUDE.md
rtk init --global       # Add RTK to ~/.claude/CLAUDE.md
```

## Token Savings Overview

| Category | Commands | Typical Savings |
|----------|----------|-----------------|
| Tests | vitest, playwright, cargo test | 90-99% |
| Build | next, tsc, lint, prettier | 70-87% |
| Git | status, log, diff, add, commit | 59-80% |
| GitHub | gh pr, gh run, gh issue | 26-87% |
| Package Managers | pnpm, npm, npx | 70-90% |
| Files | ls, read, grep, find | 60-75% |
| Infrastructure | docker, kubectl | 85% |
| Network | curl, wget | 65-70% |

Overall average: **60-90% token reduction** on common development operations.
<!-- /rtk-instructions -->

<!-- code-review-graph MCP tools -->
## MCP Tools: code-review-graph

**IMPORTANT: This project has a knowledge graph. ALWAYS use the
code-review-graph MCP tools BEFORE using Grep/Glob/Read to explore
the codebase.** The graph is faster, cheaper (fewer tokens), and gives
you structural context (callers, dependents, test coverage) that file
scanning cannot.

### When to use graph tools FIRST

- **Exploring code**: `semantic_search_nodes` or `query_graph` instead of Grep
- **Understanding impact**: `get_impact_radius` instead of manually tracing imports
- **Code review**: `detect_changes` + `get_review_context` instead of reading entire files
- **Finding relationships**: `query_graph` with callers_of/callees_of/imports_of/tests_for
- **Architecture questions**: `get_architecture_overview` + `list_communities`

Fall back to Grep/Glob/Read **only** when the graph doesn't cover what you need.

### Key Tools

| Tool | Use when |
|------|----------|
| `detect_changes` | Reviewing code changes — gives risk-scored analysis |
| `get_review_context` | Need source snippets for review — token-efficient |
| `get_impact_radius` | Understanding blast radius of a change |
| `get_affected_flows` | Finding which execution paths are impacted |
| `query_graph` | Tracing callers, callees, imports, tests, dependencies |
| `semantic_search_nodes` | Finding functions/classes by name or keyword |
| `get_architecture_overview` | Understanding high-level codebase structure |
| `refactor_tool` | Planning renames, finding dead code |

### Workflow

1. The graph auto-updates on file changes (via hooks).
2. Use `detect_changes` for code review.
3. Use `get_affected_flows` to understand impact.
4. Use `query_graph` pattern="tests_for" to check coverage.
