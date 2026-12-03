import { useTranslation } from 'react-i18next'
import { useSizingView } from '@/hooks/useSizingView'
import { useSessionStore } from '@/store/sessionStore'
import { KpiStrip } from './KpiStrip'
import { ReviewTable } from './ReviewTable'
import { SettingsBar } from './SettingsBar'
import { WorkloadChart } from './WorkloadChart'

export function ReviewView() {
  const { t } = useTranslation('review')
  const hasRows = useSessionStore((s) => s.rows !== null)
  const duplicatesIgnored = useSessionStore((s) => s.duplicatesIgnored)
  const setView = useSessionStore((s) => s.setView)
  const view = useSizingView()

  if (!hasRows)
    return (
      <div>
        <p>{t('no_data')}</p>
        <button type="button" className="underline" onClick={() => setView('upload')}>
          {t('go_upload')}
        </button>
      </div>
    )
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">{t('title')}</h2>
      {duplicatesIgnored > 0 && (
        <p role="status" className="text-sm text-slate-600 dark:text-slate-400">
          {t('duplicates_ignored', { count: duplicatesIgnored })}
        </p>
      )}
      <SettingsBar datacenters={view.datacenters} clusters={view.clusters} />
      <KpiStrip kpis={view.kpis} />
      <WorkloadChart groups={view.summary.groups} />
      <ReviewTable view={view} />
    </section>
  )
}
