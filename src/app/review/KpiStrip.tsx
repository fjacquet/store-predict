import { useTranslation } from 'react-i18next'
import type { ReviewKpis } from '@/engines/sizing/review'
import { formatPct, formatRatio, formatTiB } from '@/format'

interface KpiStripProps {
  kpis: ReviewKpis
}

const CARD =
  'rounded-[10px] p-3 shadow-[0_6px_18px_rgba(0,0,0,.45),inset_0_1px_0_rgba(255,255,255,.12)] bg-gradient-to-b from-white/10 to-white/[.03]'
const GOLD_CARD =
  'rounded-[10px] p-3 shadow-[0_6px_18px_rgba(0,0,0,.45),inset_0_1px_0_rgba(255,255,255,.12)] bg-gradient-to-b from-accent-500/20 to-accent-500/5'

function Card({
  label,
  value,
  sub,
  gold,
  hint,
  children,
}: {
  label: string
  value: string
  sub: string
  gold?: boolean
  hint?: string
  children?: React.ReactNode
}) {
  return (
    <div className={gold ? GOLD_CARD : CARD}>
      <div title={hint} className="text-[10px] uppercase tracking-wider text-slate-400">
        {label}
      </div>
      <div className={`font-mono text-xl font-bold ${gold ? 'text-accent-500' : 'text-white'}`}>
        {value}
      </div>
      <div className="text-[11px] text-ice">{sub}</div>
      {children}
    </div>
  )
}

export function KpiStrip({ kpis }: KpiStripProps) {
  const { t, i18n } = useTranslation('review')
  const loc = i18n.language
  const pct = Math.round(kpis.reviewedPct)

  return (
    <div className="grid grid-cols-2 gap-2 rounded-xl bg-linear-to-br from-primary-900 via-primary-950 to-surface-900 p-3 lg:grid-cols-4">
      <Card
        label={t('kpi.provisioned')}
        value={formatTiB(kpis.provisionedMib, loc)}
        sub={t('kpi.vms', { count: kpis.vmCount })}
      />
      <Card
        label={t('kpi.required')}
        value={formatTiB(kpis.requiredMib, loc)}
        sub={t('kpi.effective', { ratio: formatRatio(kpis.effectiveDrr, loc) })}
      />
      <Card
        gold
        label={t('kpi.unclassified')}
        value={formatTiB(kpis.unclassifiedMib, loc)}
        sub={
          kpis.unclassifiedRequiredMib > 0
            ? t('kpi.at', {
                ratio: formatRatio(kpis.unclassifiedMib / kpis.unclassifiedRequiredMib, loc),
              })
            : '—'
        }
      />
      <Card
        label={t('kpi.reviewed')}
        hint={t('kpi.reviewed_hint')}
        value={formatPct(kpis.reviewedPct, loc)}
        sub={t('kpi.of_capacity')}
      >
        <div
          role="progressbar"
          aria-label={t('kpi.reviewed')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="mt-1 h-1 rounded-sm bg-white/10"
        >
          <div
            className="h-full rounded-sm bg-gradient-to-r from-primary-400 to-primary-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </Card>
    </div>
  )
}
