export interface Workload {
  category: string
  subcategory: string
}
export interface DrrTable {
  ratio(w: Workload): number
  entries: ReadonlyArray<Workload & { ratio: number }>
}

const DEFAULT_DRR = 5

// Minimal RFC-4180-style splitter for ';' with quoted fields (embedded newlines, "" escapes).
function records(text: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let f = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        f += '"'
        i++
      } else if (c === '"') q = false
      else f += c
    } else if (c === '"') q = true
    else if (c === ';') {
      row.push(f)
      f = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(f)
      out.push(row)
      row = []
      f = ''
    } else f += c
  }
  if (f || row.length) {
    row.push(f)
    out.push(row)
  }
  return out
}

export function parseDrrCsv(text: string): DrrTable {
  const entries: Array<Workload & { ratio: number }> = []
  for (const r of records(text.replace(/^﻿/, '')).slice(1)) {
    const category = (r[0] ?? '').trim()
    const raw = (r[2] ?? '').trim()
    const ratio = raw === '' ? Number.NaN : Number(raw)
    if (!category || !Number.isFinite(ratio)) continue
    entries.push({ category, subcategory: (r[1] ?? '').trim(), ratio })
  }
  const lookup = new Map<string, number>()
  for (const e of entries) lookup.set(`${e.category}\u0000${e.subcategory}`, e.ratio)
  return {
    entries,
    ratio: (w) => lookup.get(`${w.category}\u0000${w.subcategory}`) ?? DEFAULT_DRR,
  }
}
