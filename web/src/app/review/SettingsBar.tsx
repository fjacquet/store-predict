import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StorageModel } from '@/engines/sizing/effectiveDrr'
import { useSessionStore } from '@/store/sessionStore'

const MODELS: ReadonlyArray<StorageModel> = ['powerstore', 'powerflex', 'powervault']

interface SettingsBarProps {
  datacenters: string[]
  clusters: string[]
}

const field =
  'rounded border border-slate-300 bg-white px-2 py-1 text-sm dark:border-surface-700 dark:bg-surface-800'

export function SettingsBar({ datacenters, clusters }: SettingsBarProps) {
  const { t } = useTranslation('review')
  const settings = useSessionStore((s) => s.settings)
  const scope = useSessionStore((s) => s.scope)
  const setSettings = useSessionStore((s) => s.setSettings)
  const setScope = useSessionStore((s) => s.setScope)

  // Draft only while editing; otherwise show the store value so a session restore resyncs.
  const [draft, setDraft] = useState<string | null>(null)

  const usesUnclassifiedDrr = settings.storageModel === 'powerstore'

  const pick = (e: React.ChangeEvent<HTMLSelectElement>): string[] =>
    [...e.target.selectedOptions].map((o) => o.value)

  return (
    <div className="flex flex-wrap items-end gap-4">
      <fieldset className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-0.5 text-xs dark:border-surface-700 dark:bg-surface-900">
        <legend className="sr-only">{t('settings.storage_model')}</legend>
        {MODELS.map((m) => {
          const active = settings.storageModel === m
          return (
            <button
              key={m}
              type="button"
              aria-pressed={active}
              onClick={() => setSettings({ storageModel: m })}
              className={`rounded px-2 py-1 transition-colors ${
                active
                  ? 'bg-primary-100 text-primary-900 dark:bg-primary-700 dark:text-slate-100'
                  : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {t(`settings.model_${m}`)}
            </button>
          )
        })}
      </fieldset>

      <label className="flex flex-col gap-1 text-xs">
        {t('settings.unclassified_drr')}
        <input
          disabled={!usesUnclassifiedDrr}
          title={usesUnclassifiedDrr ? undefined : t('settings.unclassified_drr_unused')}
          aria-description={usesUnclassifiedDrr ? undefined : t('settings.unclassified_drr_unused')}
          type="number"
          min={0.1}
          max={100}
          step={0.1}
          value={draft ?? String(settings.unclassifiedDrr)}
          onBlur={() => setDraft(null)}
          onChange={(e) => {
            setDraft(e.target.value)
            const n = e.target.valueAsNumber
            if (Number.isFinite(n) && n > 0 && n <= 100) setSettings({ unclassifiedDrr: n })
          }}
          className={`w-24 ${field}`}
        />
      </label>

      <label className="flex flex-col gap-1 text-xs">
        {t('settings.datacenters')}
        <select
          multiple
          value={scope.datacenters}
          onChange={(e) => setScope({ ...scope, datacenters: pick(e) })}
          className={field}
        >
          {datacenters.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-xs">
        {t('settings.clusters')}
        <select
          multiple
          value={scope.clusters}
          onChange={(e) => setScope({ ...scope, clusters: pick(e) })}
          className={field}
        >
          {clusters.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('settings.scope_hint')}</p>
    </div>
  )
}
