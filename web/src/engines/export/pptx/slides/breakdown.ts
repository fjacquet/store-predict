import { formatRatio } from '@/format'
import { addFooter, addHeader, addTable, type Ctx, newSlide, num } from '../primitives'

export function breakdownSlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const loc = m.locale
  const slide = newSlide(c)
  addHeader(c, slide, t('deck.breakdown'))
  const gib = (mib: number) => num(mib / 1024, loc, 1)
  const rows = [
    [
      t('table.category'),
      t('table.vms'),
      t('table.provisioned_gib'),
      t('table.avg_drr'),
      t('table.required_gib'),
    ],
    ...m.groups.map((g) => [
      g.category,
      num(g.vmCount, loc),
      gib(g.provisionedMib),
      formatRatio(g.drr, loc),
      gib(g.requiredMib),
    ]),
    [
      t('table.total'),
      num(m.kpis.vmCount, loc),
      gib(m.kpis.provisionedMib),
      formatRatio(m.kpis.effectiveDrr, loc),
      gib(m.kpis.requiredMib),
    ],
  ]
  // shortcut: no pagination, long lists just shrink the font; split across slides if decks ever exceed ~30 groups.
  addTable(slide, rows, { size: rows.length > 16 ? 8 : 11, rowH: rows.length > 16 ? 0.22 : 0.32 })
  addFooter(c, slide, page)
}
