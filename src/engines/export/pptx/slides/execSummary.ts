import { formatPct, formatRatio } from '@/format'
import {
  addFooter,
  addHeader,
  type Card,
  type Ctx,
  cardGrid,
  compact,
  newSlide,
  num,
} from '../primitives'
import { C } from '../theme'

export function execSummarySlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const loc = m.locale
  const slide = newSlide(c)
  addHeader(c, slide, t('deck.exec_summary'))
  const inUse = m.groups.reduce((sum, g) => sum + g.inUseMib, 0)
  const cards: Card[] = [
    { label: t('kpi.total_vms'), value: num(m.kpis.vmCount, loc) },
    { label: t('kpi.total_provisioned'), value: compact(m.kpis.provisionedMib, loc) },
    { label: t('kpi.total_in_use'), value: compact(inUse, loc) },
    { label: t('kpi.required_capacity'), value: compact(m.kpis.requiredMib, loc), accent: C.gold },
    { label: t('kpi.avg_drr'), value: formatRatio(m.kpis.effectiveDrr, loc) },
    { label: t('kpi.avg_storage'), value: compact(m.stats.avgVmSizeMib, loc) },
  ]
  // CPU/RAM are absent from many exports: no bare zeros.
  if (m.stats.totalCpus > 0)
    cards.push({ label: t('kpi.total_cpus'), value: num(m.stats.totalCpus, loc) })
  if (m.stats.totalMemoryMib > 0)
    cards.push({ label: t('kpi.total_memory'), value: compact(m.stats.totalMemoryMib, loc) })
  cards.push(
    {
      label: `${t('kpi.unclassified')} @ ${formatRatio(m.unclassifiedDrr, loc)}`,
      value: compact(m.kpis.unclassifiedMib, loc),
    },
    { label: t('kpi.reviewed'), value: formatPct(m.kpis.reviewedPct, loc) },
  )
  cardGrid(c, slide, cards, { top: 1.85, cols: 4, h: 1.3, rowGap: 0.3 })
  addFooter(c, slide, page)
}
