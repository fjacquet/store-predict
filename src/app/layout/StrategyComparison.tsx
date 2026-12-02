import { useTranslation } from 'react-i18next'
import type { LayoutMetrics, LayoutProposal, Strategy } from '@/engines/layout/models'
import { formatPct, formatTiB } from '@/format'

type Fmt = (m: LayoutMetrics, lng: string) => string
const dec = (n: number, lng: string, d = 1) =>
  new Intl.NumberFormat(lng, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n)
const int = (n: number, lng: string) => new Intl.NumberFormat(lng).format(n)

const ROWS: ReadonlyArray<[string, Fmt]> = [
  ['ds_count', (m, l) => int(m.totalDsCount, l)],
  ['raw_capacity', (m, l) => formatTiB(m.totalRawCapacityMib, l)],
  ['usable_capacity', (m, l) => formatTiB(m.totalUsableCapacityMib, l)],
  ['used_capacity', (m, l) => formatTiB(m.totalUsedCapacityMib, l)],
  ['avg_utilization', (m, l) => formatPct(m.avgUtilizationPct, l)],
  ['min_utilization', (m, l) => formatPct(m.minUtilizationPct, l)],
  ['max_utilization', (m, l) => formatPct(m.maxUtilizationPct, l)],
  ['avg_vm_density', (m, l) => dec(m.avgVmDensity, l)],
  ['max_vm_density', (m, l) => int(m.maxVmDensity, l)],
  ['iops_headroom', (m, l) => formatPct(m.iopsHeadroomPct, l)],
  ['isolation_score', (m, l) => dec(m.isolationScore, l, 2)],
  ['snapshot_rating', (m) => m.snapshotGranularityRating],
  ['oversized_vms', (m, l) => int(m.oversizedVmCount, l)],
]

export function StrategyComparison({
  proposals,
  recommended,
}: {
  proposals: LayoutProposal[]
  recommended: Strategy
}) {
  const { t, i18n } = useTranslation('layout')
  const lng = i18n.language
  return (
    <section aria-labelledby="cmp-h" className="flex flex-col gap-2">
      <h3 id="cmp-h" className="text-lg font-semibold">
        {t('comparison')}
      </h3>
      <div className="overflow-x-auto">
        <table aria-labelledby="cmp-h" className="w-full text-sm">
          <thead>
            <tr>
              <th scope="col" className="p-2 text-left">
                {t('metric')}
              </th>
              {proposals.map((p) => {
                const rec = p.strategy === recommended
                return (
                  <th
                    key={p.strategy}
                    scope="col"
                    data-recommended={rec}
                    className={`p-2 text-right ${rec ? 'bg-primary-900/10 dark:bg-primary-700/30' : ''}`}
                  >
                    {t(`strategy.${p.strategy}`)}
                    {rec && (
                      <span className="ml-2 rounded-full bg-primary-900 px-2 py-0.5 text-xs font-normal text-white dark:bg-primary-700">
                        {t('recommended')}
                      </span>
                    )}
                    <div className="text-xs font-normal text-slate-600 dark:text-slate-400">
                      {t(`strategy.${p.strategy}_desc`)}
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([key, fmt]) => (
              <tr key={key} className="border-t border-surface-100 dark:border-surface-800">
                <th scope="row" className="p-2 text-left font-normal">
                  {t(`metrics.${key}`)}
                </th>
                {proposals.map((p) => (
                  <td
                    key={p.strategy}
                    className={`p-2 text-right tabular-nums ${p.strategy === recommended ? 'bg-primary-900/10 dark:bg-primary-700/30' : ''}`}
                  >
                    {key === 'snapshot_rating'
                      ? t(`rating.${p.metrics.snapshotGranularityRating}`)
                      : fmt(p.metrics, lng)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
