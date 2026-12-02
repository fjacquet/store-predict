import { useEffect } from 'react'
import { useSessionStore } from '@/store/sessionStore'

// Warn before the tab closes while review edits would be lost.
export function useUnloadGuard(): void {
  const dirty = useSessionStore((s) => s.rows !== null && s.overrides.size > 0)
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty])
}
