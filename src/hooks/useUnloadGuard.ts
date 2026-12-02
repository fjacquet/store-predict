import { useEffect } from 'react'
import { DEFAULT_CONSTRAINTS } from '@/engines/layout/models'
import { useSessionStore } from '@/store/sessionStore'

// Warn before the tab closes while review edits would be lost.
export function useUnloadGuard(): void {
  const dirty = useSessionStore(
    (s) =>
      s.rows !== null &&
      (s.overrides.size > 0 ||
        (Object.keys(DEFAULT_CONSTRAINTS) as (keyof typeof DEFAULT_CONSTRAINTS)[]).some(
          (k) => s.layoutConstraints[k] !== DEFAULT_CONSTRAINTS[k],
        )),
  )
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
