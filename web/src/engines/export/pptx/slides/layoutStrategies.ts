import { formatPct, formatTiB } from '@/format'
import type { LayoutMetrics, Strategy } from '../../../layout/models'
import { addFooter, addHeader, addTable, addText, type Ctx, newSlide, num } from '../primitives'
import { C } from '../theme'

const STRATEGIES: Strategy[] = ['consolidation', 'performance', 'uniform']

// Row order and formatting mirror pdf_report._layout_metric_rows.
function metricRows(
  loc: string,
  rating: (r: string) => string,
): [string, (m: LayoutMetrics) => string][] {
  const tib = (v: number) => formatTiB(v, loc)
  const pct = (v: number) => formatPct(v, loc)
  return [
    ['ds_count', (m) => String(m.totalDsCount)],
    ['raw_capacity', (m) => tib(m.totalRawCapacityMib)],
    ['usable_capacity', (m) => tib(m.totalUsableCapacityMib)],
    ['used_capacity', (m) => tib(m.totalUsedCapacityMib)],
    ['avg_utilization', (m) => pct(m.avgUtilizationPct)],
    ['min_utilization', (m) => pct(m.minUtilizationPct)],
    ['max_utilization', (m) => pct(m.maxUtilizationPct)],
    ['avg_vm_density', (m) => num(m.avgVmDensity, loc, 1)],
    ['max_vm_density', (m) => String(m.maxVmDensity)],
    ['total_iops', (m) => num(m.totalIopsPlaced, loc)],
    ['max_iops_ds', (m) => num(m.maxIopsSingleDs, loc)],
    ['iops_headroom', (m) => pct(m.iopsHeadroomPct)],
    ['isolation_score', (m) => num(m.isolationScore, loc, 2)],
    ['snapshot_rating', (m) => rating(m.snapshotGranularityRating)],
    ['oversized_vms', (m) => String(m.oversizedVmCount)],
  ]
}

export function layoutStrategiesSlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const slide = newSlide(c)
  addHeader(c, slide, t('deck.layout'))
  const by = new Map(m.layout.proposals.map((p) => [p.strategy, p.metrics]))
  const rows = [
    [t('layout.metric'), ...STRATEGIES.map((k) => t(`strategy.${k}`))],
    ...metricRows(m.locale, (r) => t(`rating.${r}`)).map(([key, fmt]) => [
      t(`metric.${key}`),
      ...STRATEGIES.map((k) => {
        const metrics = by.get(k)
        return metrics ? fmt(metrics) : ''
      }),
    ]),
  ]
  const note = !m.layout.hasPerformanceData
  if (note)
    addText(slide, t('layout.no_perf_note'), 0.55, 1.12, 12.2, 0.3, {
      size: 12,
      bold: true,
      color: C.orange,
    })
  addTable(slide, rows, { y: note ? 1.5 : 1.3, rowH: 0.3, size: 10 })
  addFooter(c, slide, page)
}
