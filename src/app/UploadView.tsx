import { useTranslation } from 'react-i18next'
import { ConfirmReplaceDialog } from '@/app/ConfirmReplaceDialog'
import { UploadZone } from '@/components/UploadZone'
import { useIngest } from '@/hooks/useIngest'
import { useSessionStore } from '@/store/sessionStore'

export function UploadView() {
  const { t } = useTranslation('upload')
  const projectName = useSessionStore((s) => s.projectName)
  const setProjectName = useSessionStore((s) => s.setProjectName)
  const { ingestFiles, busy, error, pending, confirmReplace, cancelReplace } = useIngest()

  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-4">
      <h2 className="text-xl font-semibold">{t('title')}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {t('project_label')}
        <input
          type="text"
          value={projectName}
          placeholder={t('project_placeholder')}
          onChange={(e) => setProjectName(e.target.value)}
          className="rounded border border-slate-300 px-3 py-2 dark:border-surface-700 dark:bg-surface-800"
        />
      </label>
      <UploadZone onFiles={(f) => void ingestFiles(f)} disabled={busy} />
      {busy && <p aria-live="polite">{t('processing')}</p>}
      {error && (
        <p
          role="alert"
          className="rounded bg-red-50 p-3 text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {error}
        </p>
      )}
      {pending && (
        <ConfirmReplaceDialog onConfirm={() => void confirmReplace()} onCancel={cancelReplace} />
      )}
    </section>
  )
}
