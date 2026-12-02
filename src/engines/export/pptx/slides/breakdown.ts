import { formatRatio } from '@/format'
import { addFooter, addHeader, addTable, type Ctx, chunk, newSlide, num } from '../primitives'

/** Returns the number of slides emitted (rows continue on extra slides). */
export function breakdownSlide(c: Ctx, page: number): number {
  const { model: m, t } = c
  const loc = m.locale
  const gib = (mib: number) => num(mib / 1024, loc, 1)
  const header = [
    t('table.category'),
    t('table.vms'),
    t('table.provisioned_gib'),
    t('table.avg_drr'),
    t('table.required_gib'),
  ]
  const body = m.groups.map((g) => [
    g.category,
    num(g.vmCount, loc),
    gib(g.provisionedMib),
    formatRatio(g.drr, loc),
    gib(g.requiredMib),
  ])
  const total = [
    t('table.total'),
    num(m.kpis.vmCount, loc),
    gib(m.kpis.provisionedMib),
    formatRatio(m.kpis.effectiveDrr, loc),
    gib(m.kpis.requiredMib),
  ]
  const chunks = chunk(body)
  chunks.forEach((rows, i) => {
    const slide = newSlide(c)
    addHeader(c, slide, t('deck.breakdown'))
    addTable(slide, [header, ...rows, ...(i === chunks.length - 1 ? [total] : [])], { rowH: 0.3 })
    addFooter(c, slide, page + i)
  })
  return chunks.length
}
