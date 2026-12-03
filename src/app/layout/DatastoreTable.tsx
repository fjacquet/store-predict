import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { DatastoreRec, LayoutProposal, Strategy } from '@/engines/layout/models'
import { formatPct, formatTiB } from '@/format'
import type { VmRow } from '@/types'

// 70/90 % thresholds are a UI convention (not from v11).
// Style C shading: utilisation colour steps (green / orange / red).
const barColor = (p: number) => (p < 70 ? 'bg-util-low' : p < 90 ? 'bg-util-mid' : 'bg-util-high')

function Row({ ds, rows, nf }: { ds: DatastoreRec; rows: VmRow[]; nf: Intl.NumberFormat }) {
  const { t, i18n } = useTranslation('layout')
  const lng = i18n.language
  const [open, setOpen] = useState(false)
  return (
    <Fragment>
      <tr className="border-t border-surface-100 dark:border-surface-800">
        <td className="p-2">
          <button
            type="button"
            aria-expanded={open}
            aria-label={t(open ? 'ds.collapse' : 'ds.expand', { name: ds.name })}
            onClick={() => setOpen(!open)}
            className="mr-2"
          >
            {open ? '▾' : '▸'}
          </button>
          {ds.name}
        </td>
        <td className="p-2 text-right tabular-nums">{ds.vmCount}</td>
        <td className="p-2 text-right tabular-nums">
          {formatTiB(ds.usedCapacityMib, lng)} / {formatTiB(ds.usableCapacityMib, lng)}
        </td>
        <td className="p-2">
          <div className="flex items-center gap-2">
            <div className="h-2 w-24 rounded bg-surface-200 dark:bg-surface-700">
              <div
                className={`h-2 rounded ${barColor(ds.utilizationPct)}`}
                style={{ width: `${Math.min(100, ds.utilizationPct)}%` }}
              />
            </div>
            <span className="tabular-nums">{formatPct(ds.utilizationPct, lng)}</span>
          </div>
        </td>
        <td className="p-2 text-right tabular-nums">{nf.format(ds.totalIops)}</td>
        <td className="p-2">{ds.workloadTypes.join(', ')}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6} className="px-8 pb-2 text-xs text-slate-600 dark:text-slate-400">
            <ul className="columns-2 sm:columns-3">
              {ds.vmRowIndexes.map((i) => (
                <li key={i}>{rows[i]?.vmName}</li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </Fragment>
  )
}

export function DatastoreTable({
  proposals,
  recommended,
  rows,
}: {
  proposals: LayoutProposal[]
  recommended: Strategy
  rows: VmRow[]
}) {
  const { t, i18n } = useTranslation('layout')
  const nf = new Intl.NumberFormat(i18n.language)
  const [sel, setSel] = useState<Strategy>(recommended)
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const next = proposals[(i + d + proposals.length) % proposals.length]
    if (!next) return
    setSel(next.strategy)
    document.getElementById(`tab-${next.strategy}`)?.focus()
  }
  const cur = proposals.find((p) => p.strategy === sel) ?? proposals[0]
  const heads = ['name', 'vms', 'used', 'util', 'iops', 'workloads']
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-lg font-semibold">{t('detail')}</h3>
      <div role="tablist" aria-label={t('detail')} className="flex gap-1">
        {proposals.map((p, i) => (
          <button
            key={p.strategy}
            id={`tab-${p.strategy}`}
            type="button"
            role="tab"
            aria-selected={p.strategy === sel}
            aria-controls="ds-panel"
            tabIndex={p.strategy === sel ? 0 : -1}
            onClick={() => setSel(p.strategy)}
            onKeyDown={(e) => onKey(e, i)}
            className={`rounded px-3 py-1.5 text-sm ${p.strategy === sel ? 'bg-primary-900 text-white dark:bg-primary-700' : 'hover:bg-slate-100 dark:hover:bg-surface-800'}`}
          >
            {t(`strategy.${p.strategy}`)}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="ds-panel"
        aria-labelledby={`tab-${cur?.strategy}`}
        className="overflow-x-auto"
      >
        {cur && cur.datastores.length === 0 ? (
          <p className="italic">{t('no_datastores')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr>
                {heads.map((h) => (
                  <th key={h} scope="col" className="p-2 text-left">
                    {t(`ds.${h}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cur?.datastores.map((ds) => (
                <Row key={ds.name} ds={ds} rows={rows} nf={nf} />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}
