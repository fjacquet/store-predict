import { useVirtualizer } from '@tanstack/react-virtual'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DRR_TABLE } from '@/data/reference'
import type { Workload } from '@/engines/sizing/drrTable'
import { displayCategory, isReviewed } from '@/engines/sizing/review'
import { useSizingView } from '@/hooks/useSizingView'
import { useTheme } from '@/hooks/useTheme'
import { useSessionStore } from '@/store/sessionStore'
import { COLS, ReviewRow, ROW_HEIGHT, type RowProv, rowProv } from './ReviewRow'
import { WorkloadPicker } from './WorkloadPicker'

const PROVS: RowProv[] = ['rule', 'os_fallback', 'manual', 'unclassified']
type Reviewed = 'all' | 'reviewed' | 'unreviewed'
const btn =
  'rounded border border-surface-200 px-2 py-1 text-sm dark:border-surface-700 aria-pressed:bg-primary-600 aria-pressed:text-white'

export function ReviewTable() {
  const { t } = useTranslation('review')
  const view = useSizingView()
  const { resolved } = useTheme()
  const overrides = useSessionStore((s) => s.overrides)
  const setOverride = useSessionStore((s) => s.setOverride)
  const applyToMany = useSessionStore((s) => s.applyToMany)

  const [search, setSearch] = useState('')
  const [provs, setProvs] = useState<Set<RowProv>>(new Set())
  const [reviewed, setReviewed] = useState<Reviewed>('all')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [picking, setPicking] = useState<number[] | null>(null) // row indexes the picker edits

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
  const pickValue: Workload[] =
    picking?.length === 1 ? (overrides.get(picking[0] as number)?.workloads ?? []) : []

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
          <button type="button" className={btn} onClick={() => setPicking(sel)}>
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

      <div
        ref={scrollRef}
        className="max-h-[60vh] overflow-auto rounded-md border border-surface-200 dark:border-surface-700"
      >
        <table className="block">
          <thead className="sticky top-0 z-10 block">
            <tr className="flex w-full min-w-[1100px] bg-surface-100 text-left text-sm font-semibold dark:bg-surface-800">
              {COLS.filter((c) => c[0] !== 'iops' || showIops).map(([id, cls]) => (
                <th key={id} scope="col" className={`flex items-center px-2 py-2 ${cls}`}>
                  {id === 'select' ? (
                    <input
                      type="checkbox"
                      aria-label={t('table.select_all')}
                      checked={rows.length > 0 && sel.length === rows.length}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked ? new Set(rows.map((r) => r.rowIndex)) : new Set(),
                        )
                      }
                    />
                  ) : id === 'confirm' || id === 'ignore' ? (
                    <span title={t(`table.col.${id}`)}>{id === 'confirm' ? '✓' : '⊘'}</span>
                  ) : (
                    t(`table.col.${id}`)
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="block" style={{ height: virt.getTotalSize(), position: 'relative' }}>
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
                  onSelect={() => setSelected(toggle(selected, vm.rowIndex))}
                  onPatch={(patch) => setOverride(vm.rowIndex, patch)}
                  onPick={() => setPicking([vm.rowIndex])}
                />
              )
            })}
          </tbody>
        </table>
      </div>

      {picking ? (
        <WorkloadPicker
          value={pickValue}
          onChange={(workloads) => applyToMany(picking, { workloads })}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </div>
  )
}
