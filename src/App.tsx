import { lazy, Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { AppShell } from './app/AppShell'
import { UploadView } from './app/UploadView'
import { useSessionStore } from './store/sessionStore'

// Lazy: keeps ECharts out of the initial chunk (and gives the bundle gate its own chunk to measure).
const ReviewView = lazy(() =>
  import('./app/review/ReviewView').then((m) => ({ default: m.ReviewView })),
)
const ConcernsView = lazy(() =>
  import('./app/concerns/ConcernsView').then((m) => ({ default: m.ConcernsView })),
)
const LayoutView = lazy(() =>
  import('./app/layout/LayoutView').then((m) => ({ default: m.LayoutView })),
)
const ExportView = lazy(() =>
  import('./app/export/ExportView').then((m) => ({ default: m.ExportView })),
)

export default function App() {
  const { t } = useTranslation('common')
  const view = useSessionStore((s) => s.view)
  const setView = useSessionStore((s) => s.setView)
  const projectName = useSessionStore((s) => s.projectName)
  return (
    <AppShell view={view} onNavigate={setView} projectName={projectName}>
      {view === 'upload' ? <UploadView /> : null}
      {view === 'review' ? (
        <Suspense fallback={<p role="status">{t('loading')}</p>}>
          <ReviewView />
        </Suspense>
      ) : null}
      {view === 'concerns' ? (
        <Suspense fallback={<p role="status">{t('loading')}</p>}>
          <ConcernsView />
        </Suspense>
      ) : null}
      {view === 'layout' ? (
        <Suspense fallback={<p role="status">{t('loading')}</p>}>
          <LayoutView />
        </Suspense>
      ) : null}
      {view === 'export' ? (
        <Suspense fallback={<p role="status">{t('loading')}</p>}>
          <ExportView />
        </Suspense>
      ) : null}
    </AppShell>
  )
}
