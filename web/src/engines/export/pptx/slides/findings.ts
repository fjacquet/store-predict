import { addFooter, addHeader, addTable, type Ctx, newSlide, num } from '../primitives'

const ORDER: Record<string, number> = { critical: 0, warning: 1, info: 2 }

export function findingsSlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const slide = newSlide(c)
  addHeader(c, slide, t('deck.health'))
  const sorted = [...m.health.findings].sort(
    (a, b) =>
      (ORDER[a.severity] ?? 3) - (ORDER[b.severity] ?? 3) || a.checkId.localeCompare(b.checkId),
  )
  const rows = [
    [t('findings.severity'), t('findings.finding'), t('findings.affected_vms')],
    ...sorted.map((f) => [t(`severity.${f.severity}`), f.title, num(f.affectedCount, m.locale)]),
  ]
  addTable(slide, rows, {
    numericFrom: 2,
    colW: [2, 8.233, 2],
    size: rows.length > 16 ? 8 : 11,
    rowH: rows.length > 16 ? 0.22 : 0.32,
  })
  addFooter(c, slide, page)
}
