import { addFooter, addHeader, addTable, type Ctx, chunk, newSlide, num } from '../primitives'

const ORDER: Record<string, number> = { critical: 0, warning: 1, info: 2 }

/** Returns the number of slides emitted (rows continue on extra slides). */
export function findingsSlide(c: Ctx, page: number): number {
  const { model: m, t } = c
  const sorted = [...m.health.findings].sort(
    (a, b) =>
      (ORDER[a.severity] ?? 3) - (ORDER[b.severity] ?? 3) || a.checkId.localeCompare(b.checkId),
  )
  const header = [t('findings.severity'), t('findings.finding'), t('findings.affected_vms')]
  const chunks = chunk(
    sorted.map((f) => [t(`severity.${f.severity}`), f.title, num(f.affectedCount, m.locale)]),
  )
  chunks.forEach((rows, i) => {
    const slide = newSlide(c)
    addHeader(c, slide, t('deck.health'))
    addTable(slide, [header, ...rows], { numericFrom: 2, colW: [2, 8.233, 2], rowH: 0.3 })
    addFooter(c, slide, page + i)
  })
  return chunks.length
}
