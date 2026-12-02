import { useTranslation } from 'react-i18next'
import { concernsCsv, concernsFileName, detailParams } from '@/engines/health/concernsCsv'
import { NO_CLUSTER, type Severity } from '@/engines/health/healthChecks'
import { useHealthView, useSizingView } from '@/hooks/useSizingView'
import { useSessionStore } from '@/store/sessionStore'

const SEVERITIES: ReadonlyArray<Severity> = ['critical', 'warning', 'info']
const CARD =
  'rounded-[10px] p-3 shadow-[0_6px_18px_rgba(0,0,0,.45),inset_0_1px_0_rgba(255,255,255,.12)] bg-gradient-to-b from-white/10 to-white/[.03]'
const HEADING: Record<Severity, string> = {
  critical: 'text-red-700 dark:text-red-400',
  warning: 'text-amber-700 dark:text-accent-500',
  info: 'text-sky-800 dark:text-ice',
}
// Accent tokens are for the dark KPI panel only.
const ACCENT: Record<Severity, string> = {
  critical: 'text-red-400',
  warning: 'text-accent-500',
  info: 'text-ice',
}

export function ConcernsView() {
  const { t } = useTranslation('concerns')
  const hasRows = useSessionStore((s) => s.rows !== null)
  const projectName = useSessionStore((s) => s.projectName)
  const setView = useSessionStore((s) => s.setView)
  const { summary } = useSizingView()
  const health = useHealthView(summary)

  if (!hasRows)
    return (
      <div>
        <p>{t('no_data')}</p>
        <button type="button" className="underline" onClick={() => setView('upload')}>
          {t('go_upload')}
        </button>
      </div>
    )

  const download = () => {
    const url = URL.createObjectURL(
      new Blob([concernsCsv(health, t)], { type: 'text/csv;charset=utf-8' }),
    )
    const a = document.createElement('a')
    a.href = url
    a.download = concernsFileName(projectName, new Date())
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 0) // let the browser start the download first
  }
  const groups = SEVERITIES.map(
    (s) => [s, health.findings.filter((f) => f.severity === s)] as const,
  )

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">{t('title')}</h2>
        <span className="text-sm text-slate-600 dark:text-slate-400">
          {t('checked', { count: health.totalVmsChecked })}
        </span>
        <button
          type="button"
          onClick={download}
          className="ml-auto rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100 dark:border-surface-700 dark:hover:bg-surface-800"
        >
          {t('download')}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-linear-to-br from-primary-900 via-primary-950 to-surface-900 p-3">
        {groups.map(([s, items]) => (
          <div key={s} className={CARD}>
            <div className="text-[10px] uppercase tracking-wider text-slate-400">
              {t(`severity.${s}`)}
            </div>
            <div data-testid={`count-${s}`} className={`font-mono text-xl font-bold ${ACCENT[s]}`}>
              {items.length}
            </div>
          </div>
        ))}
      </div>
      {!health.hasData && <p>{t('no_scope')}</p>}
      {health.hasData && health.totalVmsChecked === 0 && <p>{t('none_checked')}</p>}
      {health.totalVmsChecked > 0 && health.findings.length === 0 && <p>{t('none')}</p>}
      {groups.map(([s, items]) =>
        items.length === 0 ? null : (
          <section key={s} aria-labelledby={`sev-${s}`} className="flex flex-col gap-2">
            <h3 id={`sev-${s}`} className={`font-semibold ${HEADING[s]}`}>
              {t(`severity.${s}`)}
            </h3>
            <ul className="flex flex-col gap-2">
              {items.map((f) => (
                <li
                  key={`${f.checkId}|${f.cluster}`}
                  className="rounded border border-slate-200 p-3 dark:border-surface-700"
                >
                  <div className="font-medium">{t(f.titleKey)}</div>
                  <p className="text-sm">{t(f.detailKey, detailParams(f, health))}</p>
                  {f.cluster && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {t('cluster', {
                        name: f.cluster === NO_CLUSTER ? t('no_cluster_label') : f.cluster,
                      })}
                    </p>
                  )}
                  {f.affectedVms.length > 0 && (
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {t('sample', { names: f.affectedVms.join(', ') })}
                    </p>
                  )}
                  <p className="text-sm italic">
                    {t('fix')}: {t(f.remediationKey)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ),
      )}
    </section>
  )
}
