import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { DRR_TABLE } from '@/data/reference'
import type { Workload } from '@/engines/sizing/drrTable'
import { formatRatio } from '@/format'

interface Props {
  value: Workload[]
  onChange(next: Workload[]): void
  onClose(): void
}

const same = (a: Workload, b: Workload) =>
  a.category === b.category && a.subcategory === b.subcategory

const byCategory = (): Map<string, typeof DRR_TABLE.entries> => {
  const m = new Map<string, Array<(typeof DRR_TABLE.entries)[number]>>()
  for (const e of DRR_TABLE.entries) m.set(e.category, [...(m.get(e.category) ?? []), e])
  return m
}
const GROUPS = byCategory()

export function WorkloadPicker({ value, onChange, onClose }: Props) {
  const { t, i18n } = useTranslation('review')
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    // jsdom (and very old browsers) lack showModal: fall back to the open attribute.
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
    d.focus()
  }, [])

  // P2-3 / calculation rule: the lowest ratio wins; ties keep the first.
  let lowest: Workload | undefined
  for (const w of value) if (!lowest || DRR_TABLE.ratio(w) < DRR_TABLE.ratio(lowest)) lowest = w

  const toggle = (w: Workload) =>
    onChange(value.some((v) => same(v, w)) ? value.filter((v) => !same(v, w)) : [...value, w])

  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-label={t('picker.title')}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className="m-auto max-h-[80vh] w-[min(36rem,92vw)] overflow-auto rounded-lg border border-surface-200 bg-surface-50 p-4 text-surface-900 backdrop:bg-black/50 dark:border-surface-700 dark:bg-surface-800 dark:text-surface-50"
    >
      <h3 className="mb-2 text-lg font-semibold">{t('picker.title')}</h3>
      <p data-testid="picker-summary" className="mb-3 text-sm">
        {lowest
          ? t('picker.effective', {
              ratio: formatRatio(DRR_TABLE.ratio(lowest), i18n.language),
              category: lowest.category,
            })
          : t('picker.none')}
      </p>
      {[...GROUPS].map(([category, entries]) => (
        <fieldset key={category} className="mb-2">
          <legend className="font-semibold">{category}</legend>
          {entries.map((e) => (
            <label key={e.subcategory} className="flex items-center gap-2 py-0.5 text-sm">
              <input
                type="checkbox"
                checked={value.some((v) => same(v, e))}
                onChange={() => toggle(e)}
              />
              {e.subcategory} ({formatRatio(e.ratio, i18n.language)})
            </label>
          ))}
        </fieldset>
      ))}
      <button
        type="button"
        onClick={onClose}
        className="mt-2 rounded bg-primary-600 px-3 py-1.5 text-sm font-semibold text-white"
      >
        {t('picker.close')}
      </button>
    </dialog>
  )
}
