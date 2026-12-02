import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useUnloadGuard } from '@/hooks/useUnloadGuard'
import { LanguageToggle } from '../components/LanguageToggle'
import { ThemeToggle } from '../components/ThemeToggle'
import { SessionButtons } from './SessionButtons'
import { VIEWS, type View } from './view'

const PRESIZION_URL = 'https://fjacquet.github.io/presizion/'
const BUILT: ReadonlyArray<View> = ['upload', 'review', 'concerns', 'layout', 'export']

const itemClass = (active: boolean): string =>
  `rounded px-3 py-1.5 text-sm transition-colors ${
    active
      ? 'bg-primary-900 text-white dark:bg-primary-700'
      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-surface-800'
  }`

interface AppShellProps {
  view: View
  onNavigate: (view: View) => void
  projectName: string
  children: ReactNode
}

export function AppShell({ view, onNavigate, projectName, children }: AppShellProps) {
  const { t } = useTranslation('common')
  useUnloadGuard()

  return (
    <>
      <header className="flex flex-wrap items-center gap-4 bg-primary-900 px-4 py-3 text-white">
        <h1 className="text-lg font-semibold">{t('app.title')}</h1>
        {projectName && <span className="text-sm text-ice">{projectName}</span>}
        <div className="ml-auto flex items-center gap-2">
          <SessionButtons />
          <ThemeToggle />
          <LanguageToggle />
        </div>
      </header>
      <nav
        aria-label={t('nav.label')}
        className="flex flex-wrap gap-1 border-b border-slate-200 px-4 py-2 dark:border-surface-700"
      >
        {VIEWS.map((v) => {
          if (v === 'compute') {
            return (
              <a
                key={v}
                href={PRESIZION_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={itemClass(false)}
              >
                {t('nav.compute')}
              </a>
            )
          }
          const built = BUILT.includes(v)
          return (
            <button
              key={v}
              type="button"
              disabled={!built}
              title={built ? undefined : t('nav.comingSoon')}
              aria-current={v === view ? 'page' : undefined}
              onClick={() => onNavigate(v)}
              className={`${itemClass(v === view)} ${built ? '' : 'cursor-not-allowed opacity-50'}`}
            >
              {t(`nav.${v}`)}
            </button>
          )
        })}
      </nav>
      <main className="flex-1 p-4">{children}</main>
    </>
  )
}
