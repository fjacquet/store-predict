import { useTranslation } from 'react-i18next'
import { useLayoutView, useSizingView } from '@/hooks/useSizingView'
import { useSessionStore } from '@/store/sessionStore'
import { ConstraintsPanel } from './ConstraintsPanel'
import { DatastoreTable } from './DatastoreTable'
import { StrategyComparison } from './StrategyComparison'

export function LayoutView() {
  const { t } = useTranslation('layout')
  const rows = useSessionStore((s) => s.rows)
  const setView = useSessionStore((s) => s.setView)
  const layoutConstraints = useSessionStore((s) => s.layoutConstraints)
  const { summary } = useSizingView()
  const { proposals, recommended, hasPerformanceData } = useLayoutView(summary, layoutConstraints)

  if (!rows)
    return (
      <div>
        <p>{t('no_data')}</p>
        <button type="button" className="underline" onClick={() => setView('upload')}>
          {t('go_upload')}
        </button>
      </div>
    )

  return (
    <section className="flex flex-col gap-6">
      <h2 className="text-xl font-semibold">{t('title')}</h2>
      <ConstraintsPanel />
      {summary.vms.length > 0 && !hasPerformanceData && (
        <p role="note" className="text-sm text-slate-600 dark:text-slate-400">
          {t('no_perf')}
        </p>
      )}
      {summary.vms.length === 0 && <p>{t('no_scope')}</p>}
      {summary.vms.length > 0 && (
        <>
          <StrategyComparison proposals={proposals} recommended={recommended} />
          <DatastoreTable proposals={proposals} recommended={recommended} rows={rows} />
        </>
      )}
    </section>
  )
}
