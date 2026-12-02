import type { EChartsOption } from 'echarts/types/dist/shared'
import { useTranslation } from 'react-i18next'
import { Chart } from '@/components/Chart'
import { UNCLASSIFIED } from '@/engines/classify/classify'
import type { WorkloadGroup } from '@/engines/sizing/calculate'
import { formatRatio, formatTiB } from '@/format'
import { ACCENT_GOLD } from '@/theme/echartsTheme'

const MIB_PER_TIB = 1024 * 1024

/** Horizontal bars of required TiB per workload group; the unclassified bar is gold. */
export function workloadOption(groups: WorkloadGroup[], locale: string): EChartsOption {
  return {
    grid: { left: 8, right: 24, top: 8, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      valueFormatter: (v) => formatTiB(Number(v) * MIB_PER_TIB, locale),
    },
    xAxis: {
      type: 'value',
      axisLabel: { formatter: (v: number) => formatTiB(v * MIB_PER_TIB, locale) },
    },
    yAxis: {
      type: 'category',
      inverse: true, // first group on top,
      data: groups.map((g) => `${g.category} (${formatRatio(g.drr, locale)})`),
    },
    series: [
      {
        type: 'bar',
        data: groups.map((g) => ({
          value: g.requiredMib / MIB_PER_TIB,
          ...(g.category === UNCLASSIFIED.category && { itemStyle: { color: ACCENT_GOLD } }),
        })),
      },
    ],
  }
}

export function WorkloadChart({ groups }: { groups: WorkloadGroup[] }) {
  const { t, i18n } = useTranslation('review')
  return (
    <section aria-label={t('chart.title')}>
      <h3 className="mb-2 text-sm font-semibold">{t('chart.title')}</h3>
      <Chart
        option={workloadOption(groups, i18n.language)}
        ariaLabel={t('chart.title')}
        style={{ height: Math.max(160, groups.length * 28 + 40), width: '100%' }}
      />
    </section>
  )
}
