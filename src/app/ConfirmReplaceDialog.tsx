import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

interface Props {
  onConfirm(): void
  onCancel(): void
}

// In-app modal (never window.confirm): asks before a new upload or restore discards review edits.
export function ConfirmReplaceDialog({ onConfirm, onCancel }: Props) {
  const { t } = useTranslation('upload')
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    // jsdom (and very old browsers) lack showModal: fall back to the open attribute.
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
    d.focus()
  }, [])

  // Close the native dialog before the parent unmounts it so the browser releases modality/focus.
  const done = (cb: () => void) => () => {
    if (ref.current?.open && typeof ref.current.close === 'function') ref.current.close()
    cb()
  }

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={t('replace.title')}
      onCancel={(e) => {
        e.preventDefault()
        done(onCancel)()
      }}
      className="m-auto w-[min(28rem,92vw)] rounded-lg border border-surface-200 bg-surface-50 p-4 text-surface-900 backdrop:bg-black/50 dark:border-surface-700 dark:bg-surface-800 dark:text-surface-50"
    >
      <h3 className="mb-2 text-lg font-semibold">{t('replace.title')}</h3>
      <p className="mb-4 text-sm">{t('replace.body')}</p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={done(onConfirm)}
          className="rounded bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white"
        >
          {t('replace.confirm')}
        </button>
        <button
          type="button"
          onClick={done(onCancel)}
          className="rounded border px-3 py-1.5 text-sm"
        >
          {t('replace.cancel')}
        </button>
      </div>
    </dialog>
  )
}
