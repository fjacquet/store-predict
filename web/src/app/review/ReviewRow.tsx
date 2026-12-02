import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Verdict } from '@/engines/classify/classify'
import type { SizedVm } from '@/engines/sizing/calculate'
import type { VmOverride } from '@/engines/sizing/effectiveDrr'
import { formatRatio, formatTiB } from '@/format'
import type { VmRow } from '@/types'
import { rowShade } from './rowShade'

export const ROW_HEIGHT = 44
// One width spec drives header AND body rows, so the flex columns can't desync.
export const COLS = [
  ['select', 'w-10'],
  ['confirm', 'w-10'],
  ['vm', 'w-44'],
  ['os', 'w-36'],
  ['cluster', 'w-28'],
  ['provisioned', 'w-24 justify-end'],
  ['workload', 'w-44'],
  ['source', 'w-28'],
  ['drr', 'w-24'],
  ['required', 'w-24 justify-end'],
  ['ignore', 'w-10'],
  ['iops', 'w-24 justify-end'],
] as const
export type ColId = (typeof COLS)[number][0]

export type RowProv = 'rule' | 'os_fallback' | 'manual' | 'unclassified'
export const rowProv = (v: Verdict, o: VmOverride | undefined): RowProv =>
  o?.workloads?.length ? 'manual' : v.provenance

const MAX_DRR = 100
// '' clears; otherwise finite, > 0, <= 100. Comma accepted as decimal separator.
const parseDrr = (s: string): number | undefined | null => {
  const x = s.trim().replace(',', '.')
  if (x === '') return undefined
  const n = Number(x)
  return Number.isFinite(n) && n > 0 && n <= MAX_DRR ? n : null
}

function DrrCell({
  value,
  placeholder,
  label,
  onCommit,
}: {
  value: number | undefined
  placeholder: string
  label: string
  onCommit(n: number | undefined): void
}) {
  const [draft, setDraft] = useState(value === undefined ? '' : String(value))
  const [prev, setPrev] = useState(value)
  // Resync when the store changes underneath (bulk apply, restore); commit happens on blur/Enter so partial input like "1e" never reaches the store.
  if (prev !== value) {
    setPrev(value)
    if (parseDrr(draft) !== value) setDraft(value === undefined ? '' : String(value))
  }
  const parsed = parseDrr(draft)
  return (
    <input
      type="text"
      inputMode="decimal"
      value={draft}
      placeholder={placeholder}
      aria-label={label}
      aria-invalid={parsed === null ? true : undefined}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => parsed !== null && parsed !== value && onCommit(parsed)}
      onKeyDown={(e) =>
        e.key === 'Enter' && parsed !== null && parsed !== value && onCommit(parsed)
      }
      className="w-20 rounded border border-surface-200 bg-transparent px-1 py-0.5 text-right aria-[invalid=true]:border-util-high dark:border-surface-700"
    />
  )
}

export interface RowProps {
  vm: VmRow
  verdict: Verdict
  override: VmOverride | undefined
  sized: SizedVm | undefined // undefined = ignored (absent from the summary)
  maxMib: number
  theme: 'light' | 'dark'
  selected: boolean
  showIops: boolean
  category: string
  top: number
  onSelect(on: boolean): void
  onPatch(patch: Partial<VmOverride>): void
  onPick(): void
}

export function ReviewRow(p: RowProps) {
  const { t, i18n } = useTranslation('review')
  const { vm, verdict, override: o, sized } = p
  const lng = i18n.language
  const prov = rowProv(verdict, o)
  const unclassified = prov === 'unclassified'
  const ignored = !!o?.ignored
  const cell = (id: ColId, extra = '') =>
    `flex items-center overflow-hidden px-2 ${COLS.find((c) => c[0] === id)?.[1]} ${extra}`
  return (
    <tr
      data-ignored={ignored}
      className={`absolute flex w-full min-w-[1100px] border-b border-surface-100 text-sm dark:border-surface-800 ${ignored ? 'opacity-40' : ''}`}
      style={{
        height: ROW_HEIGHT,
        transform: `translateY(${p.top}px)`,
        background: rowShade(vm.provisionedMib, p.maxMib, unclassified, p.theme),
      }}
    >
      <td className={cell('select')}>
        <input
          type="checkbox"
          checked={p.selected}
          aria-label={t('table.select_row', { name: vm.vmName })}
          onChange={(e) => p.onSelect(e.target.checked)}
        />
      </td>
      <td className={cell('confirm')}>
        <button
          type="button"
          aria-pressed={!!o?.confirmed}
          aria-label={t('table.confirm_row', { name: vm.vmName })}
          onClick={() => p.onPatch({ confirmed: !o?.confirmed })}
        >
          {o?.confirmed ? '✓' : '○'}
        </button>
      </td>
      <td title={vm.vmName} className={cell('vm', 'truncate')}>
        {vm.vmName}
      </td>
      <td title={vm.osName} className={cell('os', 'truncate')}>
        {vm.osName}
      </td>
      <td className={cell('cluster', 'truncate')}>{vm.cluster}</td>
      <td className={cell('provisioned', 'tabular-nums')}>{formatTiB(vm.provisionedMib, lng)}</td>
      <td className={cell('workload')}>
        <button
          type="button"
          aria-label={t('table.pick_workload', { name: vm.vmName })}
          onClick={p.onPick}
          className="truncate underline decoration-dotted"
        >
          {p.category}
        </button>
      </td>
      <td className={cell('source')}>
        <span
          title={verdict.ruleName}
          className="rounded-full bg-surface-200 px-2 py-0.5 text-xs dark:bg-surface-700"
        >
          {t(`table.prov.${prov}`)}
        </span>
      </td>
      <td className={cell('drr')}>
        <DrrCell
          value={o?.drr}
          placeholder={sized ? formatRatio(sized.drr, lng) : '—'}
          label={t('table.drr_input', { name: vm.vmName })}
          onCommit={(drr) => p.onPatch({ drr })}
        />
      </td>
      <td className={cell('required', 'tabular-nums')}>
        {sized ? formatTiB(sized.requiredMib, lng) : '—'}
      </td>
      <td className={cell('ignore')}>
        <input
          type="checkbox"
          checked={ignored}
          aria-label={t('table.ignore_row', { name: vm.vmName })}
          onChange={(e) => p.onPatch({ ignored: e.target.checked })}
        />
      </td>
      {p.showIops ? (
        <td className={cell('iops', 'tabular-nums')}>
          {vm.peakIops === null ? '—' : new Intl.NumberFormat(lng).format(vm.peakIops)}
        </td>
      ) : null}
    </tr>
  )
}
