// biome-ignore-all lint/a11y/noRedundantRoles: display:flex/block strips native table semantics in browsers, so roles stay explicit
import { useVirtualizer } from '@tanstack/react-virtual'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DRR_TABLE } from '@/data/reference'
import type { Workload } from '@/engines/sizing/drrTable'
import { displayCategory, isReviewed } from '@/engines/sizing/review'
import type { SizingView } from '@/hooks/useSizingView'
import { useTheme } from '@/hooks/useTheme'
import { useSessionStore } from '@/store/sessionStore'
import { COLS, ReviewRow, ROW_HEIGHT, type RowProv, rowProv } from './ReviewRow'
import { WorkloadPicker } from './WorkloadPicker'

const NO_SELECTION = new Set<number>()
const PROVS: RowProv[] = ['rule', 'os_fallback', 'manual', 'unclassified']
type Reviewed = 'all' | 'reviewed' | 'unreviewed'
const btn =
  'rounded border border-surface-200 px-2 py-1 text-sm dark:border-surface-700 aria-pressed:bg-primary-600 aria-pressed:text-white'

export function ReviewTable({ view }: { view: SizingView }) {
  const { t } = useTranslation('review')
  const { resolved } = useTheme()
  const overrides = useSessionStore((s) => s.overrides)
  const setOverride = useSessionStore((s) => s.setOverride)
  const applyToMany = useSessionStore((s) => s.applyToMany)

  const [search, setSearch] = useState('')
  const [provs, setProvs] = useState<Set<RowProv>>(new Set())
  const [reviewed, setReviewed] = useState<Reviewed>('all')
  // Selection is tied to the rows array it was made on: a new ingest drops it.
  const storeRows = useSessionStore((s) => s.rows)
  const [selState, setSelState] = useState({ rows: storeRows, set: new Set<number>() })
  const selected = selState.rows === storeRows ? selState.set : NO_SELECTION
  const setSelected = (set: Set<number>) => setSelState({ rows: storeRows, set })
  const [picking, setPicking] = useState<number[] | null>(null) // row indexes the picker edits
  const opener = useRef<HTMLElement | null>(null)

  const sizedBy = new Map(view.summary.vms.map((s) => [s.vm.rowIndex, s]))
  const q = search.trim().toLowerCase()
  const rows = view.inScope.filter((vm) => {
    const v = view.verdicts.get(vm.rowIndex)
    if (!v) return false
    const o = overrides.get(vm.rowIndex)
    if (q && !vm.vmName.toLowerCase().includes(q) && !vm.osName.toLowerCase().includes(q))
      return false
    if (provs.size && !provs.has(rowProv(v, o))) return false
    if (reviewed !== 'all' && isReviewed(o) !== (reviewed === 'reviewed')) return false
    return true
  })
  const sel = rows.filter((r) => selected.has(r.rowIndex)).map((r) => r.rowIndex)
  const showIops = view.inScope.some((r) => r.peakIops !== null)

  const scrollRef = useRef<HTMLDivElement>(null)
  const virt = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  })

  const toggle = <T,>(set: Set<T>, x: T): Set<T> => {
    const n = new Set(set)
    if (!n.delete(x)) n.add(x)
    return n
  }
  // Seed: the rows' shared workloads; empty when they differ.
  const key = (ws: Workload[]) =>
    ws
      .map((w) => `${w.category}\u0000${w.subcategory}`)
      .sort()
      .join('|')
  const seed = (idx: number[]): Workload[] => {
    const lists = idx.map((i) => overrides.get(i)?.workloads ?? [])
    const first = lists[0] ?? []
    return lists.every((l) => key(l) === key(first)) ? first : []
  }
  const closePicker = () => {
    setPicking(null)
    const o = opener.current
    // The opener may have been virtualized away: fall back to the scroller.
    if (o?.isConnected) o.focus()
    else scrollRef.current?.focus()
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('search_placeholder')}
          aria-label={t('search_placeholder')}
          className="rounded border border-surface-200 bg-transparent px-2 py-1 text-sm dark:border-surface-700"
        />
        {PROVS.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={provs.has(p)}
            onClick={() => setProvs(toggle(provs, p))}
            className={btn}
          >
            {t(`table.prov.${p}`)}
          </button>
        ))}
        <select
          value={reviewed}
          aria-label={t('table.reviewed_filter')}
          onChange={(e) => setReviewed(e.target.value as Reviewed)}
          className="rounded border border-surface-200 bg-transparent px-2 py-1 text-sm dark:border-surface-700 dark:bg-surface-900"
        >
          <option value="all">{t('filter_all')}</option>
          <option value="reviewed">{t('table.reviewed')}</option>
          <option value="unreviewed">{t('table.unreviewed')}</option>
        </select>
      </div>

      {sel.length > 0 ? (
        <div role="toolbar" className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btn}
            onClick={(e) => {
              opener.current = e.currentTarget
              setPicking(sel)
            }}
          >
            {t('table.bulk_workloads', { count: sel.length })}
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => applyToMany(sel, { confirmed: true })}
          >
            {t('table.bulk_confirm', { count: sel.length })}
          </button>
          <button type="button" className={btn} onClick={() => applyToMany(sel, { ignored: true })}>
            {t('table.bulk_ignore', { count: sel.length })}
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => applyToMany(sel, { ignored: false })}
          >
            {t('table.bulk_unignore', { count: sel.length })}
          </button>
        </div>
      ) : null}

      <section
        ref={scrollRef}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: scrollable region must be keyboard-reachable (WCAG 2.1.1); also the focus fallback when the opener is virtualized away
        tabIndex={0}
        aria-label={t('table.scroller')}
        className="max-h-[60vh] overflow-auto rounded-md border border-surface-200 dark:border-surface-700"
      >
        <table role="table" aria-rowcount={rows.length + 1} className="block">
          <thead role="rowgroup" className="sticky top-0 z-10 block">
            <tr
              role="row"
              aria-rowindex={1}
              className="flex w-full min-w-[1100px] bg-surface-100 text-left text-sm font-semibold dark:bg-surface-800"
            >
              {COLS.filter((c) => c[0] !== 'iops' || showIops).map(([id, cls]) => (
                <th
                  key={id}
                  role="columnheader"
                  scope="col"
                  className={`flex items-center px-2 py-2 ${cls}`}
                >
                  {id === 'select' ? (
                    <input
                      type="checkbox"
                      aria-label={t('table.select_all')}
                      ref={(el) => {
                        if (el) el.indeterminate = sel.length > 0 && sel.length < rows.length
                      }}
                      checked={rows.length > 0 && sel.length === rows.length}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked ? new Set(rows.map((r) => r.rowIndex)) : new Set(),
                        )
                      }
                    />
                  ) : id === 'confirm' || id === 'ignore' ? (
                    <span role="img" aria-label={t(`table.col.${id}`)} title={t(`table.col.${id}`)}>
                      {id === 'confirm' ? '✓' : '⊘'}
                    </span>
                  ) : (
                    t(`table.col.${id}`)
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody
            role="rowgroup"
            className="block"
            style={{ height: virt.getTotalSize(), position: 'relative' }}
          >
            {virt.getVirtualItems().map((item) => {
              const vm = rows[item.index]
              const verdict = vm && view.verdicts.get(vm.rowIndex)
              if (!vm || !verdict) return null
              const o = overrides.get(vm.rowIndex)
              return (
                <ReviewRow
                  key={vm.rowIndex}
                  vm={vm}
                  verdict={verdict}
                  override={o}
                  sized={sizedBy.get(vm.rowIndex)}
                  maxMib={view.maxProvisionedMib}
                  theme={resolved}
                  selected={selected.has(vm.rowIndex)}
                  showIops={showIops}
                  category={displayCategory(verdict, o, DRR_TABLE)}
                  top={item.start}
                  index={item.index}
                  onSelect={() => setSelected(toggle(selected, vm.rowIndex))}
                  onPatch={(patch) => setOverride(vm.rowIndex, patch)}
                  onPick={(el) => {
                    opener.current = el
                    setPicking([vm.rowIndex])
                  }}
                />
              )
            })}
          </tbody>
        </table>
      </section>

      {picking ? (
        <WorkloadPicker
          initial={seed(picking)}
          onApply={(workloads) =>
            applyToMany(picking, { workloads: workloads.length ? workloads : undefined })
          }
          onClose={closePicker}
        />
      ) : null}
    </div>
  )
}
