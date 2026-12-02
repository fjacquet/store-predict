import { useState } from 'react'
import { AppShell } from './app/AppShell'
import type { View } from './app/view'

export default function App() {
  const [view, setView] = useState<View>('upload')
  return (
    <AppShell view={view} onNavigate={setView} projectName="">
      {null}
    </AppShell>
  )
}
