import { useTranslation } from 'react-i18next'
import { download } from '@/download'
import { serializeSession, sessionFileName } from '@/engines/session/sessionFile'
import { useSessionStore } from '@/store/sessionStore'

export function SessionButtons() {
  const { t } = useTranslation('common')
  const hasRows = useSessionStore((s) => s.rows !== null)
  if (!hasRows) return null

  const save = () => {
    const s = useSessionStore.getState()
    const now = new Date()
    const text = serializeSession(
      {
        projectName: s.projectName,
        sourceNames: s.sourceNames,
        rows: s.rows ?? [],
        overrides: [...s.overrides],
        settings: s.settings,
        scope: s.scope,
        layoutConstraints: s.layoutConstraints,
      },
      now,
    )
    download(text, sessionFileName(s.projectName, now), 'application/json')
  }

  return (
    <button
      type="button"
      onClick={save}
      className="rounded border border-white/40 px-3 py-1 text-sm hover:bg-white/10"
    >
      {t('session.save')}
    </button>
  )
}
