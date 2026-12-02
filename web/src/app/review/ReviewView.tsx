import { useTranslation } from 'react-i18next'
import { useSizingView } from '@/hooks/useSizingView'
import { useSessionStore } from '@/store/sessionStore'
import { KpiStrip } from './KpiStrip'
import { SettingsBar } from './SettingsBar'
import { WorkloadChart } from './WorkloadChart'

export function ReviewView() {
  const { t } = useTranslation('review')
  const hasRows = useSessionStore((s) => s.rows !== null)
  const unclassifiedDrr = useSessionStore((s) => s.settings.unclassifiedDrr)
  const view = useSizingView()

  if (!hasRows) return <p>{t('no_data')}</p>
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{t('title')}</h2>
      <SettingsBar datacenters={view.datacenters} clusters={view.clusters} />
      <KpiStrip kpis={view.kpis} unclassifiedDrr={unclassifiedDrr} />
      <WorkloadChart groups={view.summary.groups} />
    </section>
  )
}
