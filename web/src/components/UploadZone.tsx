import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface UploadZoneProps {
  onFiles(files: File[]): void
  disabled?: boolean
}

const ACCEPT = '.xlsx,.csv,.zip,.json'
const ACCEPT_RE = /\.(xlsx|csv|zip|json)$/i

/** Drag-and-drop zone with click-to-browse. Files never leave the tab; parsing happens downstream. */
export function UploadZone({ onFiles, disabled }: UploadZoneProps) {
  const { t } = useTranslation('upload')
  const inputRef = useRef<HTMLInputElement>(null)
  const inputId = useId()
  const [isDragging, setIsDragging] = useState(false)

  const accept = (list: FileList | null) => {
    const files = [...(list ?? [])].filter((f) => ACCEPT_RE.test(f.name))
    if (files.length) onFiles(files)
  }

  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={t('drop_label')}
      className={`flex w-full appearance-none flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-12 text-center transition-colors ${
        isDragging
          ? 'border-accent-500 bg-accent-500/10'
          : 'border-slate-300 bg-white hover:border-primary-400 dark:border-surface-700 dark:bg-surface-800'
      } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setIsDragging(true)
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setIsDragging(false)
        if (!disabled) accept(e.dataTransfer.files)
      }}
      onClick={() => inputRef.current?.click()}
    >
      <span className="text-xl font-semibold">{t('drop_label')}</span>
      <span className="text-xs text-slate-500 dark:text-slate-400">{t('supported_formats')}</span>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          accept(e.target.files)
          e.target.value = '' // allow re-selecting the same file
        }}
      />
    </button>
  )
}
