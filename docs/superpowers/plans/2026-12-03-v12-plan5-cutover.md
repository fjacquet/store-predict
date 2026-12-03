# v12 Plan 5 — Cutover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Retire the Python/NiceGUI app and make the browser-only TypeScript app the product (v12.0.0), deployable to GitHub Pages with MkDocs under `/docs/`.

**Architecture:** Delete Python, Docker and the parity oracle. Hoist `web/` to the repo root. Fix the v11 IOPS default-lookup bug that parity forced us to mirror. Replace CI with one Node gate and one Pages workflow that builds the app at the root and MkDocs under `/docs/`, plus redirect stubs for old doc URLs. Write the ADR, README, CLAUDE.md and CHANGELOG for v12.0.0.

**Tech Stack:** React 19, TS strict, Vite 8, Vitest, Biome. MkDocs Material is used for the docs only, and is installed in CI from `docs/requirements.txt`. GitHub Actions `actions/deploy-pages`.

**Spec:** `docs/superpowers/specs/2026-12-02-typescript-rewrite-design.md`, sections "Repository layout during transition" (Cutover) and "Deployment".

## Global Constraints

- Nothing in this plan pushes, tags, merges, releases or triggers a Pages deploy. Workflows are written and validated locally only.
- `samples/` is real customer data. It stays gitignored after the hoist. Never open, print or commit it, or anything derived from it. The gitignored `web/golden/` is not moved into git; ignore or leave the untracked directory.
- Vite `base` = `/store-predict/`. The app is served at `https://fjacquet.github.io/store-predict/` and MkDocs at `https://fjacquet.github.io/store-predict/docs/`.
- Old MkDocs URLs (`/store-predict/<page>/`) get redirect stubs to `/store-predict/docs/<page>/`. Stubs never shadow an app file (`index.html`, `assets/`, `theme-init.js`, favicons).
- The app CSP in `index.html` stays as is, with `connect-src 'self'`.
- The gate after the hoist, run from the repo root: `npm run typecheck && npx @biomejs/biome check . && npm run test:coverage && npm run build && npm run check:bundle-size && npm run check:supply-chain`. The engines coverage gate is ≥ 75 %.
- Version 12.0.0 in `package.json`, `mkdocs.yml` `extra.version: v12.0.0`, and a CHANGELOG `## [12.0.0]` section dated 2026-12-03.
- Commit messages end with the session attribution lines given by the controller.
- Shell commands are prefixed with `rtk` where practical.

## Review Focus

- **Hoist path drift:** configs that still say `web/` (biome includes, vitest coverage paths, `scripts/*.mjs` dist paths, `.gitignore`, `CLAUDE.md`, workflows) would silently skip checks. Every config must resolve from the root.
- **Redirect stubs shadowing app files:** an old doc page called `index` or `assets` must not overwrite the app. Test the generator against such a collision.
- **The IOPS fix changes layout numbers** for files without performance data. The UI note and the CHANGELOG must say so. Files with performance data must be unchanged.
- **Leftover Python references:** README, getting-started, the Makefile, dependabot and `.dockerignore` must not tell users to run Docker or `uv`.
- **Customer data leaking into git during the hoist:** `git status` after `git mv` must show no `golden/` or `samples/` path.

---

### Task 1: Remove the Python app and the parity oracle

**Files:**
- Delete: `src/`, `tests/`, `scripts/` (all the Python scripts plus `start.sh`/`stop.sh`), `docker/`, `Dockerfile`, `docker-compose.yml`, `.dockerignore` (if present), `pyproject.toml`, `uv.lock`, `pyrightconfig.json`, `Makefile`, `sbom.cyclonedx.json`, `delta.txt` (tracked), `public/fonts/`, `public/vendor/`
- Delete: `web/src/__tests__/parity.test.ts`, plus any golden loader or helper used only by it
- Create: `docs/requirements.txt` (the MkDocs deps copied from the `docs` extra in `pyproject.toml`, with the same version pins)
- Modify: `.github/dependabot.yml` (if present): drop pip-for-the-app and docker; add `pip` for `/docs` and `npm` for `/web`. Task 2 moves npm to `/`.
- Modify: `web/src/data/` header note or `CLAUDE.md`: `rules.json`, `DRR.csv` and `IOPS.csv` are now the source of truth, edited by hand.

- [ ] **Step 1:** Before deleting anything, run the web gate (`cd web && npm run test:coverage`) and record in the report that parity passed on HEAD. This is the last oracle run.
- [ ] **Step 2:** Delete the files listed above with `git rm -r`. Keep the root `public/` favicons and `logo.svg` for Task 2.
- [ ] **Step 3:** Grep `web/` for `golden`, `export_rules`, `export_golden` and `samples`. Remove the dead references. The test and runtime code must not reference Python paths.
- [ ] **Step 4:** Run the web gate (`cd web && npm run typecheck && npx @biomejs/biome check . && npm run test:coverage && npm run build`). Expected: green, with 1 fewer test file.
- [ ] **Step 5:** Commit `chore!: remove Python app, Docker and parity oracle`.

### Task 2: Hoist `web/` to the repo root

**Files:**
- Move: everything tracked under `web/` to `/` (`git mv`), including `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`, `vitest.config.ts`, `tsconfig*.json`, `biome.json`, `src/`, `public/theme-init.js`, `scripts/*.mjs`
- Merge: the root `public/` (favicons and `logo.svg`) and `web/public/` into `public/`. Add `<link rel="icon">` (svg, plus the png fallback) and `apple-touch-icon` to `index.html`.
- Merge: `web/.gitignore` into the root `.gitignore`. Drop the Python sections. Keep `samples/`, `golden/`, `node_modules/`, `dist/`, `coverage/`, `site/`.
- Modify: every path that names `web/`: `biome.json`, `vitest.config.ts`, `scripts/check-*.mjs`, `.github/workflows/web.yml`, `.github/dependabot.yml` (npm directory `/`), `CLAUDE.md`

- [ ] **Step 1:** Write a test `src/__tests__/repoLayout.test.ts`. It asserts that `index.html` contains `rel="icon"`, and that `public/favicon.svg` and `public/theme-init.js` exist (use `node:fs` from the repo root). Run it: FAIL.
- [ ] **Step 2:** `git mv` the tree. Remove the now-empty `web/`, leaving the untracked `web/golden`/`web/node_modules`/`web/dist`/`web/coverage` on disk. Run `npm ci` at the root.
- [ ] **Step 3:** Fix the paths. Run `git status --short | grep -E 'golden|samples'`. Expected: no output.
- [ ] **Step 4:** Run the root gate (Global Constraints). Expected: green, and the repoLayout test passes. `npm run build` output is in `dist/` with `base` `/store-predict/`.
- [ ] **Step 5:** Commit `refactor!: hoist web app to repo root`.

### Task 3: Fix the IOPS default lookup (former ruling P3-R2)

**Files:**
- Modify: `src/engines/layout/layout.ts` (`generateAllProposals`), `src/engines/layout/layout.test.ts`
- Modify: the Layout screen note text in `src/app/layout/` and its i18n keys in all four locales
- Modify: `CHANGELOG.md` (Unreleased), replacing the P3-R2 "fix pending" wording

**Interfaces:**
- `IOPS.csv` keys are `"<Workload Category>/<Subcategory>"`, for example `Database/Microsoft SQL`. The map returned by `parseIopsCsv` is keyed by that full string.

- [ ] **Step 1:** Add the failing test `uses_workload_iops_default_when_no_performance_data`. Give it a summary with no `peakIops`, containing one VM categorised `Database` / `Microsoft SQL` and one `Unknown (Reducible)` / `Unknown (Reducible)`. Build the map from the real `IOPS.csv` via `parseIopsCsv`. Assert that the placed peak IOPS are 500 and 50. Use whatever field the proposal exposes, such as the datastore IOPS sum. Add a second test: a category missing from the CSV falls back to `DEFAULT_IOPS_FALLBACK` (50). Run: FAIL on the first.
- [ ] **Step 2:** Look up `iops.get(\`${category}/${subcategory}\`) ?? DEFAULT_IOPS_FALLBACK`. Use the field names the summary row actually carries, and the same display category the VM uses (for multi-workload rows, the lowest-DRR one). Delete the parity comment.
- [ ] **Step 3:** Change the Layout note. With no performance data, IOPS are now *estimated per workload from the IOPS defaults*, and the performance strategy and headroom remain indicative. Update all 4 locales, keeping key parity.
- [ ] **Step 4:** Run the gate. Expected: green. Existing layout tests that pinned 50-for-everything are updated with a one-line reason.
- [ ] **Step 5:** Commit `fix(layout): IOPS defaults looked up by workload category/subcategory`.

### Task 4: CI and the GitHub Pages workflow

**Files:**
- Delete: `.github/workflows/extra-checks.yml`, `.github/workflows/release.yml` (the Python, Docker and SBOM pipeline), `.github/workflows/docs.yml`, `.github/workflows/web.yml`
- Replace: `.github/workflows/ci.yml`. A Node job runs `actions/setup-node` (the version from `.nvmrc` or `package.json` engines; add `engines.node` if missing) and `npm run check:supply-chain && npm ci`, then the root gate. A docs job runs `pip install -r docs/requirements.txt && mkdocs build --strict`. Triggers: push and pull_request on `maincd` and `main`.
- Create: `.github/workflows/pages.yml`, on push to the default branch plus `workflow_dispatch`. Steps: build the app (`npm ci && npm run build`); `mkdocs build --strict -d dist/docs`; `node scripts/docs-redirects.mjs site-urls dist`; `actions/upload-pages-artifact` with `dist`; `actions/deploy-pages`. Permissions `pages: write, id-token: write`, plus a concurrency group.
- Modify: `.github/workflows/security.yml`. Drop the Python and Docker steps. Keep or adapt CodeQL to `javascript-typescript`. Add `npm audit --omit=dev --audit-level=high`.
- Create: `scripts/docs-redirects.mjs` and `src/__tests__/docsRedirects.test.ts`
- Modify: `mkdocs.yml`: `site_url: https://fjacquet.github.io/store-predict/docs/`

**Interfaces:**
- `scripts/docs-redirects.mjs` exports `redirectStubs(pages: string[], reserved: Set<string>): Map<string, string>`. It maps the output path (`<page>/index.html`) to the stub HTML. It also has a CLI: `node scripts/docs-redirects.mjs <mkdocs-site-dir> <out-dir>`. The CLI walks `<out-dir>/docs` for `**/index.html` page dirs and writes the stubs into `<out-dir>`. Stub: `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=/store-predict/docs/<page>/"><link rel="canonical" href="/store-predict/docs/<page>/"><a href="/store-predict/docs/<page>/">…</a>`. It has no script, so the app CSP is irrelevant.

- [ ] **Step 1:** Write the tests:
  - `redirect_stub_points_to_docs_path`: `getting-started` → `getting-started/index.html`, containing `url=/store-predict/docs/getting-started/`.
  - `nested_pages`: `adr/index` → `adr/index.html`.
  - `reserved_paths_never_overwritten`: pages `assets` and `docs` produce no stub. The root docs index produces no root `index.html`.

  Run: FAIL.
- [ ] **Step 2:** Implement the script (Node stdlib only). Run the tests: PASS.
- [ ] **Step 3:** Write the workflows. Validate the YAML locally (`npx --yes yaml-lint` or `python3 -c 'import yaml…'`). If `actionlint` is installed, run it too. Pin actions to major tags as the existing workflows do.
- [ ] **Step 4:** Assemble the artifact locally:
  - `npm run build`
  - `.venv/bin/pip install -r docs/requirements.txt` (the `.venv` stays on disk; if it is missing, use `uvx --with-requirements docs/requirements.txt mkdocs build`)
  - `mkdocs build --strict -d dist/docs`
  - `node scripts/docs-redirects.mjs dist/docs dist`

  Then check that `dist/index.html` is the app, `dist/docs/index.html` exists, and `dist/getting-started/index.html` is a stub. Report a file count.
- [ ] **Step 5:** Commit `ci: Node gate and Pages workflow (app at root, MkDocs under /docs/)`.

### Task 5: Docs, ADR and v12.0.0

**Files:**
- Create: `docs/adr/089-browser-only-typescript-rewrite.md`. Cover the context (the Python pain points from the spec Intent), the decision (the vatlas stack, browser-only, Pages, the semantic tier and ADR-080 reroute dropped, PDF dropped, session as file), and the consequences. It supersedes the Python-specific ADRs. List them by number after reading `docs/adr/index.md`; at least 080 and 082–087 are superseded.
- Modify: `docs/adr/index.md`: add 089 and mark the superseded entries.
- Rewrite: `README.md`. Cover what it is, the live URL, privacy (data never leaves the browser), the features, local dev (`npm ci && npm run dev`), the gate, and the docs link. No Docker or uv.
- Rewrite: `docs/getting-started.md` and `docs/user-guide/index.md` for the browser app: the screens (Upload, Review, Scope, Concerns, Layout, Export), session save and restore as a file, and PPTX/XLSX export. Keep the existing structure where it is still true.
- Modify: `docs/architecture.md`. Replace the Python pipeline description with the engines, workers and hooks layout (paths from `CLAUDE.md`).
- Rewrite: `CLAUDE.md` for the TS project: stack, commands, architecture, privacy rules (fetchGuard, CSP, localStorage keys), conventions (i18n 4 locales with FR primary, noUseMemo rule, `samples/` rule, `rtk` prefix). Keep the RTK and code-review-graph sections.
- Modify: `CHANGELOG.md`. Turn `Unreleased` into `## [12.0.0] - 2026-12-03` with a BREAKING section (no server, no Docker image, Python session archives not importable, PDF dropped, new URL), and move the Plan 1–5 bullets under it.
- Modify: `package.json` `version` to `12.0.0`; `mkdocs.yml` `extra.version: v12.0.0`.

- [ ] **Step 1:** Grep for stale instructions: `grep -rniE 'docker|uv (pip|sync|run)|nicegui|pytest|python -m store_predict|STORAGE_SECRET' README.md CLAUDE.md docs/*.md docs/user-guide`. List each hit in the report.
- [ ] **Step 2:** Write the files. Leave historical ADRs, research pages and the old CHANGELOG entries untouched.
- [ ] **Step 3:** Run `mkdocs build --strict` (as in Task 4) and confirm it passes. Re-run the Step 1 grep; the only hits allowed are historical/BREAKING mentions.
- [ ] **Step 4:** Run the root gate. Expected: green.
- [ ] **Step 5:** Commit `docs!: v12.0.0 — browser-only rewrite (ADR-089)`.
