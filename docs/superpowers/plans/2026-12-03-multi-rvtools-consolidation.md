# Multi-RVTools Consolidation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Load up to four RVTools exports (plus at most one LiveOptics) as one estate, counting a VM present in several exports once.

**Architecture:** `ingest()` concatenates the RVTools rows in upload order, drops repeats of a non-empty `VM UUID`, then runs the existing LiveOptics join and template filter; it returns the row list plus a duplicate count. The worker passes the count through, the store keeps it (not persisted), and the Review screen shows it.

**Tech Stack:** TypeScript strict, Vitest, Zustand, react-i18next (en/fr/de/it), SheetJS (tests build synthetic workbooks).

**Spec:** `docs/superpowers/specs/2026-12-03-multi-rvtools-consolidation-design.md`

## Global Constraints

- 1–5 files per upload; RVTools 1–4; LiveOptics 0–1; one LiveOptics file alone still works; a session `.json` must be loaded alone.
- Same non-empty `VM UUID` = same VM, kept once, row from the **first file in upload order**. Same name with different UUID = both kept. Rows without UUID are never de-duplicated.
- The duplicate count is not written to the session file (`SESSION_SCHEMA_VERSION` unchanged).
- Per-file limit unchanged: 100 MiB.
- All user-facing strings through react-i18next in en/fr/de/it; `src/i18n/keyParity.test.ts` must pass.
- Engines stay pure (no React/DOM/Zustand in `src/engines/`); no `vi.mock`; synthetic fixtures only — never read `samples/` or real customer exports in tests.
- Shell commands are prefixed with `rtk` (project CLAUDE.md).

## Review Focus

1. Two exports of the same vCenter taken on different dates (same UUID, different capacity): the first file's values win — pinned in Task 1 (`duplicate_uuid_keeps_first_file_row`).
2. An old RVTools without a `VM UUID` column: nothing is de-duplicated, nothing crashes — Task 1 (`no_uuid_column_keeps_all_rows`).
3. LiveOptics VM names that exist in the second RVTools only still get joined — Task 1 (`liveoptics_joins_across_all_rvtools`).
4. LiveOptics delivered as `.zip` next to several RVTools — Task 1 (`three_rvtools_plus_liveoptics_zip`).
5. Six files dropped at once: rejected before the worker runs, previous analysis untouched — Task 2 (`six_files_rejected_before_worker`).

---

### Task 1: Engine — consolidate several RVTools in `ingest`

**Files:**

- Modify: `src/engines/parser/ingest.ts`
- Modify: `src/engines/parser/rvtools.ts` (expose the UUID per row)
- Modify: `src/engines/parser/errors.ts` (English text of `file_count`, `same_format`)
- Modify: `src/worker/handleParse.ts`, `src/worker/handleParse.test.ts`
- Test: `src/engines/parser/ingest.test.ts`

**Interfaces:**

- Produces: `export interface IngestResult { rows: VmRow[]; duplicatesIgnored: number }` and `ingest(files: InputFile[]): IngestResult` in `ingest.ts`.
- Produces: `parseRvtoolsKeyed(wb: ParsedWorkbook): { row: VmRow; uuid: string }[]` in `rvtools.ts` (`uuid` = trimmed `VM UUID`, `''` when absent); `parseRvtools(wb)` becomes `parseRvtoolsKeyed(wb).map((k) => k.row)`.
- Produces: `ParseResponse` ok branch becomes `{ kind: 'ok'; rows: VmRow[]; duplicatesIgnored: number }` in `handleParse.ts`.

Rules for `ingest` (in this order):

1. `files.length` outside 1–5 → `IngestionError('file_count')`.
2. Detect formats (zip unwrapped first, as today). Let `rv` = RVTools count, `lo` = others.
3. `rv > 4` → `file_count`. `lo > 1`, or `rv === 0 && files.length > 1` → `same_format`.
4. Parse each RVTools with `parseRvtoolsKeyed`, in upload order; drop templates; then walk the rows keeping a `Set` of seen non-empty UUIDs — a repeat is dropped and counted in `duplicatesIgnored`.
5. If one LiveOptics file: `rows = mergeDualSources(rvRows, loRows)`; single LiveOptics alone: `rows = loRows`.
6. Filter templates, reassign `rowIndex` 0..n-1 (unchanged code path).

English messages (`errors.ts`):

- `file_count`: `Provide 1 to 5 files: up to 4 RVTools and at most one LiveOptics.`
- `same_format`: `Upload at most one LiveOptics file, together with 1 to 4 RVTools files.`

- [ ] **Step 1: Write the failing tests** in `ingest.test.ts` (build RVTools workbooks with the file's existing `book()` helper; add a `VM UUID` header). Replace `two_rvtools_files_rejected` and update every existing `ingest(...)` call to read `.rows`.

```ts
it('two_rvtools_concatenated', () => {
  const r = ingest([{ name: 'a.xlsx', bytes: rvBook([['a', 'u1', 100]]) }, { name: 'b.xlsx', bytes: rvBook([['b', 'u2', 200]]) }])
  expect(r.rows.map((x) => x.vmName)).toEqual(['a', 'b'])
  expect(r.duplicatesIgnored).toBe(0)
})
it('duplicate_uuid_keeps_first_file_row', () => {
  const r = ingest([{ name: 'a.xlsx', bytes: rvBook([['vm', 'u1', 100]]) }, { name: 'b.xlsx', bytes: rvBook([['vm', 'u1', 999], ['x', 'u3', 5]]) }])
  expect(r.rows.map((x) => [x.vmName, x.provisionedMib])).toEqual([['vm', 100], ['x', 5]])
  expect(r.duplicatesIgnored).toBe(1)
})
it('same_name_different_uuid_both_kept', () => {
  const r = ingest([{ name: 'a.xlsx', bytes: rvBook([['vm', 'u1', 1]]) }, { name: 'b.xlsx', bytes: rvBook([['vm', 'u2', 2]]) }])
  expect(r.rows).toHaveLength(2)
  expect(r.duplicatesIgnored).toBe(0)
})
it('no_uuid_column_keeps_all_rows', () => { /* two workbooks without the VM UUID column, same VM name → 2 rows, 0 duplicates */ })
it('liveoptics_joins_across_all_rvtools', () => { /* LO row named like a VM of the 2nd RVTools → that row gets LO peakIops */ })
it('three_rvtools_plus_liveoptics_zip', () => { /* 3 RVTools + zipSync({'LiveOptics_x.xlsx': loBook}) → 4 VMs total, no error */ })
it('five_rvtools_rejected', () => expect(() => ingest(fiveRv)).toThrow(/1 to 5 files/))
it('two_liveoptics_rejected', () => expect(() => ingest([rv, lo, lo2])).toThrow(/at most one LiveOptics/))
```

Update `handleParse.test.ts` `rvtools_workbook_ok` to also assert `res.duplicatesIgnored === 0`.

- [ ] **Step 2: Run, expect failures** — `rtk npx vitest run src/engines/parser/ingest.test.ts src/worker/handleParse.test.ts` → new tests FAIL (`same_format` thrown / `.rows` undefined).

- [ ] **Step 3: Implement** `parseRvtoolsKeyed`, the new `ingest` rules above, the two messages, and the `handleParse` ok branch (`{ kind: 'ok', rows: r.rows, duplicatesIgnored: r.duplicatesIgnored }`).

- [ ] **Step 4: Run** `rtk npx vitest run src/engines src/worker` and `rtk npm run typecheck` → all PASS / 0 errors (typecheck will flag `useIngest.ts` only if it reads fields that changed; it reads `res.rows`, which still exists).

- [ ] **Step 5: Commit** — `feat(ingest): consolidate up to four RVTools exports, de-duplicated by VM UUID`.

---

### Task 2: UI — accept the files, show the duplicate count

**Files:**

- Modify: `src/hooks/useIngest.ts` (limit 2 → 5; pass the count to the store)
- Modify: `src/store/sessionStore.ts` (new field)
- Modify: `src/app/review/ReviewView.tsx` (status line)
- Modify: `src/i18n/locales/{en,fr,de,it}/upload.json`, `src/i18n/locales/{en,fr,de,it}/review.json`
- Test: `src/hooks/useIngest.test.tsx`, `src/store/sessionStore.test.ts`, `src/app/review/ReviewView.test.tsx` (create if absent)

**Interfaces:**

- Consumes: `ParseResponse` ok branch `{ rows, duplicatesIgnored }` (Task 1).
- Produces: store field `duplicatesIgnored: number` (initial `0`); `loadRows(rows: VmRow[], sourceNames: string[], duplicatesIgnored = 0): void`; `restoreSession` and `reset` set it to `0`.

Strings (keys exact; text exact for en and fr; de/it translate the same meaning):

- `upload.drop_label` en: `Drop up to four RVTools files and one LiveOptics file (.xlsx, .csv, .zip), or a saved session (.json)` · fr: `Déposez jusqu'à quatre fichiers RVTools et un fichier LiveOptics (.xlsx, .csv, .zip), ou une session enregistrée (.json)`
- `upload.too_many_files` en: `Upload at most five data files (up to four RVTools and one LiveOptics).` · fr: `Téléversez au maximum cinq fichiers de données (jusqu'à quatre RVTools et un LiveOptics).`
- `upload.ingest.file_count` / `upload.ingest.same_format`: en = the Task 1 English messages; fr: `Fournissez 1 à 5 fichiers : jusqu'à 4 RVTools et au plus un LiveOptics.` / `Chargez au plus un fichier LiveOptics, avec 1 à 4 fichiers RVTools.`
- `review.duplicates_ignored` en: `{{count}} VM(s) present in several RVTools files were counted once.` · fr: `{{count}} VM présente(s) dans plusieurs fichiers RVTools ont été comptée(s) une seule fois.`

- [ ] **Step 1: Write the failing tests**

```ts
// sessionStore.test.ts
it('load_rows_keeps_duplicate_count_restore_resets_it', () => {
  s().loadRows([row], ['a.xlsx', 'b.xlsx'], 3)
  expect(s().duplicatesIgnored).toBe(3)
  s().restoreSession(file)          // any valid SessionFileV1 fixture already used in this file
  expect(s().duplicatesIgnored).toBe(0)
})
// useIngest.test.tsx
it('six_files_rejected_before_worker', async () => {
  // six .xlsx File objects; state from beforeEach must be untouched
  expect(result.current.error).toBe('Upload at most five data files (up to four RVTools and one LiveOptics).')
  expect(s().sourceNames).toEqual(['old.xlsx'])
})
// ReviewView.test.tsx
it('shows_duplicate_count_only_when_positive', () => {
  // loadRows(rows, ['a','b'], 2) → getByRole('status') has text '2 VM(s) present in several RVTools files were counted once.'
  // loadRows(rows, ['a'], 0) → queryByRole('status') is null
})
```

- [ ] **Step 2: Run, expect failures** — `rtk npx vitest run src/store src/hooks/useIngest.test.tsx src/app/review/ReviewView.test.tsx`.

- [ ] **Step 3: Implement** the store field, `useIngest` (`files.length > 5`; `loadRows(res.rows, names, res.duplicatesIgnored)`), and in `ReviewView` a `<p role="status">` under the title rendered only when `duplicatesIgnored > 0`, styled like other secondary text (`text-sm text-slate-600 dark:text-slate-400`). Add the strings to all four locales.

- [ ] **Step 4: Run the full gate** — `rtk npm run typecheck && rtk npx @biomejs/biome check . && rtk npm run test:coverage && rtk npm run build && rtk npm run check:bundle-size` → all pass.

- [ ] **Step 5: Commit** — `feat(upload): load several RVTools exports and report duplicates`.

---

### Task 3: Docs and version 12.1.0

**Files:**

- Modify: `docs/user-guide/index.md:19`, `docs/getting-started.md:15`
- Modify: `CHANGELOG.md` (new `## [12.1.0] - <date>` under `## [Unreleased]`), `package.json` + `package-lock.json` (`npm version 12.1.0 --no-git-tag-version`), `mkdocs.yml` (`version: v12.1.0`)

- [ ] **Step 1:** Replace the upload sentence in both docs with: up to four RVTools exports plus one LiveOptics can be loaded together; a VM found in several RVTools files (same VM UUID) is counted once, keeping the first file's row; the Review screen says how many were merged.
- [ ] **Step 2:** CHANGELOG `### Added` entry describing the same in one bullet; bump versions.
- [ ] **Step 3: Verify** — `uvx --with-requirements docs/requirements.txt mkdocs build --strict` → no warnings; `rtk npx vitest run` → pass.
- [ ] **Step 4: Commit** — `docs: multi-RVTools consolidation (v12.1.0)`.
