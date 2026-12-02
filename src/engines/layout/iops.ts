// Mirrors layout_models._load_iops_from_csv: ';'-delimited, header skipped, non-numeric rows skipped.
export function parseIopsCsv(text: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const line of text.split(/\r?\n/).slice(1)) {
    const i = line.indexOf(';')
    if (i < 0) continue
    const key = line.slice(0, i).trim()
    const raw = line.slice(i + 1).trim()
    const v = Number(raw)
    if (key && raw !== '' && Number.isFinite(v)) out.set(key, v)
  }
  return out
}
