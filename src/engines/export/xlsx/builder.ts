import * as XLSX from 'xlsx'
import { guardFormula } from '../../health/concernsCsv'
import type { LayoutMetrics, Strategy } from '../../layout/models'
import type { ExportModel, ExportStrings } from '../model'

type Cell = XLSX.CellObject | undefined

const GIB = 1024
const TIB = 1024 * 1024
const F_NUM = '#,##0.0'
const F_INT = '#,##0'
const F_DRR = '0.0'

const text = (v: string): Cell => ({ t: 's', v: guardFormula(v) })
// Labels come from our own i18n bundle, never from customer data: no guard needed.
const label = (v: string): Cell => ({ t: 's', v })
const num = (v: number | null | undefined, z: string): Cell =>
  v == null || !Number.isFinite(v) ? undefined : { t: 'n', v, z }

// Excel sheet names: <= 31 chars, none of []:*?/\
const sheetName = (s: string): string => s.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31)

function addSheet(wb: XLSX.WorkBook, name: string, aoa: Cell[][], widths: number[]): void {
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws['!cols'] = widths.map((wch) => ({ wch }))
  XLSX.utils.book_append_sheet(wb, ws, sheetName(name))
}

const prefix = (checkId: string): string => checkId.split('.')[0] ?? checkId

const STRATEGIES: Strategy[] = ['consolidation', 'performance', 'uniform']

// [metric key, extractor, kind]; 'tib' columns are MiB converted to TiB (Python layout sheet unit).
const LAYOUT_ROWS: Array<
  [string, (m: LayoutMetrics) => number | string, 'int' | 'tib' | 'num' | 'rating']
> = [
  ['ds_count', (m) => m.totalDsCount, 'int'],
  ['raw_capacity', (m) => m.totalRawCapacityMib / TIB, 'tib'],
  ['usable_capacity', (m) => m.totalUsableCapacityMib / TIB, 'tib'],
  ['used_capacity', (m) => m.totalUsedCapacityMib / TIB, 'tib'],
  ['avg_utilization', (m) => m.avgUtilizationPct, 'num'],
  ['min_utilization', (m) => m.minUtilizationPct, 'num'],
  ['max_utilization', (m) => m.maxUtilizationPct, 'num'],
  ['avg_vm_density', (m) => m.avgVmDensity, 'num'],
  ['max_vm_density', (m) => m.maxVmDensity, 'num'],
  ['total_iops', (m) => m.totalIopsPlaced, 'int'],
  ['max_iops_ds', (m) => m.maxIopsSingleDs, 'int'],
  ['iops_headroom', (m) => m.iopsHeadroomPct, 'num'],
  ['isolation_score', (m) => m.isolationScore, 'num'],
  ['snapshot_rating', (m) => m.snapshotGranularityRating, 'rating'],
  ['oversized_vms', (m) => m.oversizedVmCount, 'int'],
]

export function buildXlsx(model: ExportModel, strings: ExportStrings): ArrayBuffer {
  const t = (k: string): string => strings[k] ?? k
  const wb = XLSX.utils.book_new()
  wb.Props = { Title: model.projectName }
  const { stats: s, kpis: k } = model
  const inUseMib = model.groups.reduce((a, g) => a + g.inUseMib, 0)

  const kv = (key: string, unit: string, v: Cell): Cell[] => [
    label(unit ? `${t(key)} (${unit})` : t(key)),
    v,
  ]
  const summary: Cell[][] = [
    [label(t('sheet.metric')), label(t('sheet.value'))],
    [label(t('report_title')), text(model.projectName)],
    kv('kpi.storage_model', '', label(t(`model.${model.storageModel}`))),
    kv('kpi.total_vms', '', num(k.vmCount, F_INT)),
    kv('kpi.ignored_vms', '', num(model.ignoredCount, F_INT)),
    kv('kpi.total_cpus', '', num(s.totalCpus, F_INT)),
    kv('kpi.total_memory', 'GiB', num(s.totalMemoryMib / GIB, F_NUM)),
    kv('kpi.total_provisioned', 'GiB', num(k.provisionedMib / GIB, F_NUM)),
    kv('kpi.total_in_use', 'GiB', num(inUseMib / GIB, F_NUM)),
    kv('kpi.required_capacity', 'GiB', num(k.requiredMib / GIB, F_NUM)),
    kv('kpi.weighted_drr', '', num(k.effectiveDrr, F_DRR)),
    kv('kpi.unclassified_drr', '', num(model.unclassifiedDrr, F_DRR)),
    kv('kpi.unclassified', 'GiB', num(k.unclassifiedMib / GIB, F_NUM)),
    kv('kpi.reviewed', '%', num(k.reviewedPct, F_NUM)),
    kv('kpi.avg_cpus', '', num(s.avgVmCpus, F_NUM)),
    kv('kpi.avg_memory', 'GiB', num(s.avgVmMemoryMib / GIB, F_NUM)),
    kv('kpi.avg_storage', 'GiB', num(s.avgVmSizeMib / GIB, F_NUM)),
    kv('kpi.largest_vm', '', text(s.largestVmName)),
  ]
  if (s.hasPerformanceData)
    summary.push(
      kv('kpi.total_avg_iops', '', num(s.totalAvgIops, F_INT)),
      kv('kpi.hottest_vm', '', text(`${s.maxVmPeakIopsName} (${Math.round(s.maxVmPeakIops)})`)),
      kv('kpi.peak_throughput', 'MB/s', num(s.peakThroughputMbs, F_NUM)),
      kv(
        'kpi.total_iops_8k',
        '',
        num(
          model.vms.reduce((a, v) => a + (v.iops8kEquivalent ?? 0), 0),
          F_INT,
        ),
      ),
    )
  addSheet(wb, t('sheet.summary'), summary, [34, 40])

  if (model.groups.length) {
    const rows: Cell[][] = [
      [
        t('table.category'),
        t('table.vms'),
        t('table.provisioned_gib'),
        t('table.in_use_gib'),
        t('table.avg_drr'),
        t('table.required_gib'),
      ].map(label),
    ]
    for (const g of model.groups)
      rows.push([
        text(g.category),
        num(g.vmCount, F_INT),
        num(g.provisionedMib / GIB, F_NUM),
        num(g.inUseMib / GIB, F_NUM),
        num(g.drr, F_DRR),
        num(g.requiredMib / GIB, F_NUM),
      ])
    rows.push([
      label(t('table.total')),
      num(k.vmCount, F_INT),
      num(k.provisionedMib / GIB, F_NUM),
      num(inUseMib / GIB, F_NUM),
      num(k.effectiveDrr, F_DRR),
      num(k.requiredMib / GIB, F_NUM),
    ])
    addSheet(wb, t('sheet.breakdown'), rows, [28, 8, 18, 16, 10, 16])
  }

  if (model.vms.length) {
    const perf = s.hasPerformanceData
    const head = [
      'table.vm_name',
      'table.os',
      'table.datacenter',
      'table.cluster',
      'table.workload',
      'table.subcategory',
      'table.provenance',
      'table.rule',
      'table.drr',
      'table.provisioned_gib',
      'table.in_use_gib',
      'table.required_gib',
      ...(perf ? ['table.peak_iops', 'table.avg_iops', 'table.peak_mbs', 'table.iops_8k'] : []),
      'table.reviewed',
    ]
    const rows: Cell[][] = [head.map((h) => label(t(h)))]
    for (const v of model.vms)
      rows.push([
        text(v.name),
        text(v.os),
        text(v.datacenter),
        text(v.cluster),
        text(v.category),
        text(v.subcategory),
        label(t(`provenance.${v.provenance}`)),
        text(v.ruleName),
        num(v.drr, F_DRR),
        num(v.provisionedMib / GIB, F_NUM),
        num(v.inUseMib / GIB, F_NUM),
        num(v.requiredMib / GIB, F_NUM),
        ...(perf
          ? [
              num(v.peakIops, F_INT),
              num(v.avgIops, F_INT),
              num(v.peakThroughputMbs, F_NUM),
              num(v.iops8kEquivalent, F_INT),
            ]
          : []),
        label(t(v.reviewed ? 'table.yes' : 'table.no')),
      ])
    addSheet(
      wb,
      t('sheet.vm_detail'),
      rows,
      [30, 24, 14, 16, 22, 22, 14, 20, 8, 16, 14, 16, 12, 12, 12, 12, 10],
    )
  }

  const { proposals, recommended, hasPerformanceData } = model.layout
  if (proposals.length) {
    const byStrategy = new Map(proposals.map((p) => [p.strategy, p]))
    const title = (st: Strategy): string =>
      st === recommended
        ? `${t(`strategy.${st}`)} (${t('strategy.recommended')})`
        : t(`strategy.${st}`)
    const present = STRATEGIES.filter((st) => byStrategy.has(st))
    const rows: Cell[][] = []
    if (!hasPerformanceData) rows.push([label(t('layout.no_perf_note'))], [])
    rows.push([label(t('layout.metric')), ...present.map((st) => label(title(st)))])
    for (const [key, get, kind] of LAYOUT_ROWS) {
      const metricLabel = t(`metric.${key}`)
      rows.push([
        label(kind === 'tib' ? `${metricLabel} (TiB)` : metricLabel),
        ...present.map((st): Cell => {
          const m = byStrategy.get(st)?.metrics
          const v = m ? get(m) : 0
          if (typeof v === 'string') return label(t(`rating.${v}`))
          return num(v, kind === 'int' ? F_INT : F_NUM)
        }),
      ])
    }
    const byRow = new Map(model.vms.map((v) => [v.rowIndex, v]))
    for (const st of present) {
      rows.push(
        [],
        [label(title(st))],
        [
          t('ds.name'),
          t('ds.raw_cap'),
          t('ds.used'),
          t('ds.util'),
          t('ds.vms'),
          t('ds.iops'),
          t('ds.workloads'),
        ].map(label),
      )
      for (const ds of byStrategy.get(st)?.datastores ?? []) {
        rows.push([
          text(ds.name),
          num(ds.rawCapacityMib / TIB, F_NUM),
          num(ds.usedCapacityMib / TIB, F_NUM),
          num(ds.utilizationPct, F_NUM),
          num(ds.vmCount, F_INT),
          num(ds.totalIops, F_INT),
          text([...ds.workloadTypes].sort().join(', ')),
        ])
        // Python writes each assigned VM under its datastore (name, provisioned TiB, required TiB, category).
        for (const ri of ds.vmRowIndexes) {
          const v = byRow.get(ri)
          if (v)
            rows.push([
              label(`  ${guardFormula(v.name)}`),
              num(v.provisionedMib / TIB, F_NUM),
              num(v.requiredMib / TIB, F_NUM),
              undefined,
              undefined,
              undefined,
              text(v.category),
            ])
        }
      }
    }
    addSheet(wb, t('sheet.layout'), rows, [34, 26, 26, 26, 12, 12, 30])
  }

  if (model.health.findings.length) {
    const rows: Cell[][] = [
      [
        t('findings.finding'),
        t('findings.severity'),
        t('findings.category'),
        t('findings.affected_vms'),
        t('findings.detail'),
        t('findings.cluster'),
        t('findings.remediation'),
      ].map(label),
    ]
    const sev = { critical: 0, warning: 1, info: 2 } as const
    const sorted = [...model.health.findings].sort(
      (a, b) =>
        sev[a.severity] - sev[b.severity] ||
        (a.checkId < b.checkId ? -1 : a.checkId > b.checkId ? 1 : 0),
    )
    for (const f of sorted)
      rows.push([
        text(f.title),
        label(t(`severity.${f.severity}`)),
        label(strings[`findings.category_${prefix(f.checkId)}`] ?? prefix(f.checkId)),
        num(f.affectedCount, F_INT),
        text(f.detail),
        text(f.cluster),
        text(f.remediation),
      ])
    addSheet(wb, t('sheet.findings'), rows, [34, 12, 22, 12, 60, 18, 60])
  }

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}
