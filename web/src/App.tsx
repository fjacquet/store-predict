import { AppShell } from './app/AppShell'
import { UploadView } from './app/UploadView'
import { useSessionStore } from './store/sessionStore'

export default function App() {
  const view = useSessionStore((s) => s.view)
  const setView = useSessionStore((s) => s.setView)
  const projectName = useSessionStore((s) => s.projectName)
  return (
    <AppShell view={view} onNavigate={setView} projectName={projectName}>
      {view === 'upload' ? <UploadView /> : null}
    </AppShell>
  )
}
