import { type ChangeEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LogoError, validateLogo } from '@/engines/export/logo'
import type { ExportLocale, ExportModel } from '@/engines/export/model'
import { useExport } from '@/hooks/useExport'
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '@/i18n'
import { useSessionStore } from '@/store/sessionStore'

const btn =
  'rounded bg-primary-900 px-4 py-2 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-primary-700'
const field =
  'rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-surface-700 dark:bg-surface-900'

interface Logo {
  bytes: Uint8Array
  mime: 'image/png' | 'image/jpeg'
  url: string
}

export function ExportView() {
  const { t } = useTranslation('export')
  const { t: tc, i18n } = useTranslation('common')
  const { t: tl } = useTranslation('layout')
  const rows = useSessionStore((s) => s.rows)
  const setView = useSessionStore((s) => s.setView)
  const projectName = useSessionStore((s) => s.projectName)
  const setProjectName = useSessionStore((s) => s.setProjectName)
  const { exportAs, busy, error, summary, health, recommended } = useExport()
  const fileInput = useRef<HTMLInputElement>(null)
  const [locale, setLocale] = useState<ExportLocale>(
    (i18n.resolvedLanguage as SupportedLanguage | undefined) ?? 'en',
  )
  const [logo, setLogo] = useState<Logo | null>(null)
  const [logoError, setLogoError] = useState<string | null>(null)
  const logoUrl = logo?.url

  // Revoke the preview object URL when it changes or on unmount.
  useEffect(() => {
    if (!logoUrl) return
    return () => URL.revokeObjectURL(logoUrl)
  }, [logoUrl])

  if (!rows)
    return (
      <div>
        <p>{t('screen.empty')}</p>
        <button type="button" className="underline" onClick={() => setView('upload')}>
          {t('screen.go_upload')}
        </button>
      </div>
    )

  async function onLogo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const { mime } = validateLogo(bytes, file.name)
      setLogo({ bytes, mime, url: URL.createObjectURL(new Blob([bytes], { type: mime })) })
      setLogoError(null)
    } catch (err) {
      setLogo(null)
      setLogoError(err instanceof LogoError ? t(`screen.logo_${err.code}`) : t('screen.logo_type'))
    }
  }

  const run = (kind: 'pptx' | 'xlsx') =>
    exportAs(kind, {
      locale,
      logo: logo ? ({ bytes: logo.bytes, mime: logo.mime } satisfies ExportModel['logo']) : null,
    })

  return (
    <section className="flex max-w-xl flex-col gap-4">
      <h2 className="text-xl font-semibold">{t('screen.title')}</h2>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        {t('screen.summary', {
          vms: summary.vms.length,
          findings: health.findings.length,
          strategy: tl(`strategy.${recommended}`),
        })}
      </p>
      <label className="flex flex-col gap-1 text-sm">
        {t('screen.project')}
        <input
          className={field}
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('screen.language')}
        <select
          className={field}
          value={locale}
          onChange={(e) => setLocale(e.target.value as ExportLocale)}
        >
          {SUPPORTED_LANGUAGES.map((l) => (
            <option key={l} value={l}>
              {tc(`lang.${l}`)}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-2 text-sm">
        <label className="flex flex-col gap-1">
          {t('screen.logo')}
          <input
            ref={fileInput}
            type="file"
            accept=".png,.jpg,.jpeg"
            onChange={onLogo}
            aria-describedby={logoError ? 'logo-error' : undefined}
            aria-invalid={logoError ? true : undefined}
          />
        </label>
        {logo && (
          <div className="flex items-center gap-3">
            <img src={logo.url} alt={t('screen.logo_preview')} className="max-h-12" />
            <button
              type="button"
              className="underline"
              onClick={() => {
                setLogo(null)
                fileInput.current?.focus() // the button unmounts: keep keyboard focus
              }}
            >
              {t('screen.logo_remove')}
            </button>
          </div>
        )}
        {logoError && (
          <p id="logo-error" role="alert">
            {logoError}
          </p>
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className={btn}
          disabled={busy}
          aria-busy={busy}
          onClick={() => run('pptx')}
        >
          {t('screen.download_pptx')}
        </button>
        <button
          type="button"
          className={btn}
          disabled={busy}
          aria-busy={busy}
          onClick={() => run('xlsx')}
        >
          {t('screen.download_xlsx')}
        </button>
      </div>
      {busy && <p role="status">{t('screen.generating')}</p>}
      {error && <p role="alert">{error}</p>}
      <p className="text-xs text-slate-500">{t('screen.local_only')}</p>
    </section>
  )
}
