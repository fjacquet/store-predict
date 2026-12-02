import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlacementConstraints } from '@/engines/layout/models'
import { formatTiB } from '@/format'
import { useSessionStore } from '@/store/sessionStore'

const MIB_PER_TIB = 1024 * 1024
const PRESETS_TIB = [2, 4, 8, 16, 32, 64] as const

const num = (s: string): number =>
  s.trim() === '' ? Number.NaN : Number(s.trim().replace(',', '.'))
const pct = (n: number) => Number.isFinite(n) && n >= 0 && n < 100

interface FieldDef {
  key: Exclude<keyof PlacementConstraints, 'maxDsCapacityMib'>
  label: string
  ok(n: number): boolean
}
const FIELDS: FieldDef[] = [
  { key: 'maxVmsPerDs', label: 'max_vms', ok: (n) => Number.isInteger(n) && n >= 1 && n <= 500 },
  { key: 'iopsBudgetPerDs', label: 'iops_budget', ok: (n) => Number.isFinite(n) && n > 0 },
  { key: 'snapshotReservePct', label: 'snapshot', ok: pct },
  { key: 'growthMarginPct', label: 'growth', ok: pct },
]

function NumField({
  id,
  label,
  hint,
  value,
  ok,
  onCommit,
}: {
  id: string
  label: string
  hint: string
  value: number
  ok(n: number): boolean
  onCommit(n: number): void
}) {
  const [draft, setDraft] = useState(String(value))
  const [prev, setPrev] = useState(value)
  // Resync when the store changes underneath (session restore); partial input never reaches the store.
  if (prev !== value) {
    setPrev(value)
    if (num(draft) !== value) setDraft(String(value))
  }
  const n = num(draft)
  const valid = ok(n)
  const { t } = useTranslation('layout')
  const commit = () => valid && n !== value && onCommit(n)
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        aria-invalid={valid ? undefined : true}
        aria-describedby={id}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        className="w-32 rounded border border-surface-200 bg-transparent px-2 py-1 text-right tabular-nums aria-[invalid=true]:border-util-high dark:border-surface-700"
      />
      <span
        id={id}
        className={`text-xs ${valid ? 'text-slate-600 dark:text-slate-400' : 'text-red-700 dark:text-red-400'}`}
      >
        {valid ? hint : t('invalid', { hint })}
      </span>
    </label>
  )
}

export function ConstraintsPanel() {
  const { t, i18n } = useTranslation('layout')
  const c = useSessionStore((s) => s.layoutConstraints)
  const set = useSessionStore((s) => s.setLayoutConstraints)
  return (
    <section aria-label={t('settings')} className="flex flex-col gap-3">
      <fieldset className="flex flex-wrap items-center gap-1">
        <legend className="mb-1 text-sm">{t('ds_size')}</legend>
        {PRESETS_TIB.map((n) => {
          const on = c.maxDsCapacityMib === n * MIB_PER_TIB
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              onClick={() => set({ maxDsCapacityMib: n * MIB_PER_TIB })}
              className={`rounded border px-3 py-1 text-sm ${on ? 'border-primary-900 bg-primary-900 text-white dark:bg-primary-700' : 'border-surface-200 dark:border-surface-700'}`}
            >
              {t('tib', { n })}
            </button>
          )
        })}
        <span className="ml-2 text-sm text-slate-600 dark:text-slate-400">
          {t('current', { value: formatTiB(c.maxDsCapacityMib, i18n.language) })}
        </span>
      </fieldset>
      <div className="flex flex-wrap gap-4">
        {FIELDS.map((f) => (
          <NumField
            key={f.key}
            id={`hint-${f.key}`}
            label={t(f.label)}
            hint={t(`hint.${f.label}`)}
            value={c[f.key]}
            ok={f.ok}
            onCommit={(n) => set({ [f.key]: n })}
          />
        ))}
      </div>
    </section>
  )
}
