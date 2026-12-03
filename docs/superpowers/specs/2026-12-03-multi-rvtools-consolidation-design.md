# Multi-RVTools consolidation — design (short)

**Status:** approved 2026-12-03 · **Size:** small change · **Target:** v12.1.0

## Intent

A customer has two projects, each exported with RVTools. The pre-sales engineer wants
**one figure for one PowerStore array that hosts both projects**: load the exports
together, size them as one estate, review VM by VM, and export one deck and workbook.
No per-project breakdown.

## Goals

- Upload up to **4 RVTools** files at once, plus **at most one LiveOptics** file.
- Concatenate the RVTools VMs, then run the existing pipeline (LiveOptics join,
  classification, sizing, health, layout, exports) on the combined set.
- **De-duplicate** VMs present in several exports: same VMware `VM UUID` = same VM,
  counted once (the row from the first file in upload order is kept). Same name with a
  different UUID = two VMs, both kept. Rows without a UUID are never de-duplicated.
- Tell the user how many duplicates were dropped after the load, on the Review screen
  (the app switches there once loaded), in the 4 locales.
- Keep every source file name in `sourceNames` (session file, exports), as today.

## Non-goals

- Per-project breakdown, project tag per VM, project filter, side-by-side sizing.
- Adding a file to an analysis already loaded (a new upload still replaces everything,
  with the existing "replace current analysis?" confirmation).
- Several LiveOptics files (still rejected).

## Anti-goals

- Counting the same VM twice when the exports overlap (same failure class as the
  vPartition over-count fixed in 12.0.2).
- Persisting anything new in the browser; customer data still never leaves it.

## Approaches considered

1. **Load all RVTools together at upload (chosen).** One ingest call, one estate;
   smallest change, matches "one figure".
2. Append a second export to an open session. Rejected: must reconcile review edits
   already made, more UI and state, not needed.
3. Merge the exports in Excel beforehand. Rejected: manual, error-prone.

## Decided behaviour

- File rules: 1–5 files; RVTools count 1–4; LiveOptics count 0–1; a LiveOptics-only
  upload of one file still works as today. Two LiveOptics → existing `same_format`-style
  error (wording updated to cover the new rules). More than 5 files, or more than 4
  RVTools → `file_count` error. A session `.json` must still be loaded alone.
- Upload-order of RVTools files decides which duplicate row is kept.
- LiveOptics join stays by VM name against the combined RVTools rows
  (`mergeDualSources`, unchanged semantics).
- Templates are dropped before de-duplication (so they never count as duplicates);
  `rowIndex` is reassigned at the end, as today.
- The duplicate count travels in the worker's `ok` response, is kept in the store until
  the next load or restore, and is not persisted in the session file.
- Per-file size limit unchanged (100 MiB per file).

## Left to the builder

- Where the UUID lives during ingest (parser-internal; adding it to `VmRow` would
  change the session schema — avoid unless needed).
- Exact i18n keys and wording; drop-zone label update to say several RVTools files
  are accepted.
- Tests: synthetic workbooks only (two RVTools sharing one UUID; same name different
  UUID; 2 RVTools + 1 LiveOptics; 5 RVTools rejected; 2 LiveOptics rejected).
