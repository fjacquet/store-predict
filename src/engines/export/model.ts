import type { VmRow } from '@/types'
import type { Verdict } from '../classify/classify'
import { detailParams } from '../health/concernsCsv'
import { type HealthFinding, type HealthResult, NO_CLUSTER } from '../health/healthChecks'
import type { LayoutProposal, PlacementConstraints, Strategy } from '../layout/models'
import type { SizingSummary, WorkloadGroup } from '../sizing/calculate'
import type { DrrTable } from '../sizing/drrTable'
import type { SizingSettings, StorageModel, VmOverride } from '../sizing/effectiveDrr'
import { displaySubcategory, isReviewed, type ReviewKpis } from '../sizing/review'

export type ExportLocale = 'en' | 'fr' | 'de' | 'it'

export type ExportStrings = Record<string, string>

export interface ExportVm {
  rowIndex: number
  name: string
  os: string
  cluster: string
  datacenter: string
  category: string
  subcategory: string
  provenance: 'rule' | 'os_fallback' | 'manual' | 'unclassified'
  ruleName: string
  provisionedMib: number
  inUseMib: number
  drr: number
  requiredMib: number
  peakIops: number | null
  avgIops: number | null
  peakThroughputMbs: number | null
  iops8kEquivalent: number | null
  reviewed: boolean
}

/** Local calendar date, so the file name matches the user's clock. */
function localIsoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export interface ExportModel {
  projectName: string
  generatedAt: string
  locale: ExportLocale
  storageModel: StorageModel
  unclassifiedDrr: number
  kpis: ReviewKpis
  groups: WorkloadGroup[]
  vms: ExportVm[]
  // Mirrors CalculationSummary (calculation.py) over the in-scope, non-ignored VMs.
  stats: {
    totalCpus: number
    totalMemoryMib: number
    avgVmCpus: number
    avgVmMemoryMib: number
    avgVmSizeMib: number
    largestVmName: string
    largestVmProvisionedMib: number
    hasPerformanceData: boolean
    totalAvgIops: number
    maxVmPeakIops: number
    maxVmPeakIopsName: string
    peakThroughputMbs: number
  }
  ignoredCount: number
  health: {
    totalVmsChecked: number
    findings: Array<
      Omit<HealthFinding, 'titleKey' | 'detailKey' | 'remediationKey'> & {
        title: string
        detail: string
        remediation: string
      }
    >
  }
  layout: {
    proposals: LayoutProposal[]
    recommended: Strategy
    hasPerformanceData: boolean
    constraints: PlacementConstraints
  }
  logo: { bytes: Uint8Array; mime: 'image/png' | 'image/jpeg' } | null
}

export function buildExportModel(input: {
  /** In-scope rows (the sizing view's `inScope`), so every count matches the scoped KPIs. */
  rows: VmRow[]
  summary: SizingSummary
  kpis: ReviewKpis
  verdicts: ReadonlyMap<number, Verdict>
  overrides: ReadonlyMap<number, VmOverride>
  settings: SizingSettings
  table: DrrTable
  health: HealthResult
  layout: { proposals: LayoutProposal[]; recommended: Strategy; hasPerformanceData: boolean }
  constraints: PlacementConstraints
  projectName: string
  locale: ExportLocale
  now: Date
  logo: ExportModel['logo']
  translate: (key: string, opts?: Record<string, unknown>) => string
}): ExportModel {
  const { summary, verdicts, overrides, health, translate } = input
  const vms = summary.vms
    .map((s): ExportVm => {
      const v = verdicts.get(s.vm.rowIndex)
      if (!v) throw new Error(`buildExportModel: no verdict for VM row ${s.vm.rowIndex}`)
      const o = overrides.get(s.vm.rowIndex)
      return {
        rowIndex: s.vm.rowIndex,
        name: s.vm.vmName,
        os: s.vm.osName,
        cluster: s.vm.cluster,
        datacenter: s.vm.datacenter,
        category: s.category,
        subcategory: displaySubcategory(v, o, input.table),
        provenance: o?.workloads?.length ? 'manual' : v.provenance,
        ruleName: v.ruleName,
        provisionedMib: s.vm.provisionedMib,
        inUseMib: s.vm.inUseMib,
        drr: s.drr,
        requiredMib: s.requiredMib,
        peakIops: s.vm.peakIops,
        avgIops: s.vm.avgIops,
        peakThroughputMbs: s.vm.peakThroughputMbs,
        iops8kEquivalent: s.vm.iops8kEquivalent,
        reviewed: isReviewed(o),
      }
    })
    .sort((a, b) => b.provisionedMib - a.provisionedMib)
  const n = (x: number | null | undefined) => (x == null || Number.isNaN(x) ? 0 : x)
  const sized = summary.vms.map((x) => x.vm)
  const count = sized.length
  const totalCpus = sized.reduce((t, r) => t + Math.trunc(n(r.numCpus)), 0)
  const totalMemoryMib = sized.reduce((t, r) => t + n(r.memoryMib), 0)
  let largest: VmRow | undefined
  let hottest: VmRow | undefined
  for (const r of sized) {
    if (!largest || r.provisionedMib > largest.provisionedMib) largest = r
    if (!hottest || n(r.peakIops) > n(hottest.peakIops)) hottest = r
  }
  const hasPerformanceData = sized.some((r) => n(r.peakIops) > 0)
  const stats: ExportModel['stats'] = {
    totalCpus,
    totalMemoryMib,
    avgVmCpus: count ? totalCpus / count : 0,
    avgVmMemoryMib: count ? totalMemoryMib / count : 0,
    avgVmSizeMib: count ? summary.totalProvisionedMib / count : 0,
    largestVmName: largest?.vmName ?? '',
    largestVmProvisionedMib: largest?.provisionedMib ?? 0,
    hasPerformanceData,
    totalAvgIops: sized.reduce((t, r) => t + n(r.avgIops), 0),
    maxVmPeakIops: hasPerformanceData ? n(hottest?.peakIops) : 0,
    maxVmPeakIopsName: hasPerformanceData ? (hottest?.vmName ?? '') : '',
    peakThroughputMbs: sized.reduce((m, r) => Math.max(m, n(r.peakThroughputMbs)), 0),
  }
  return {
    projectName: input.projectName,
    generatedAt: localIsoDate(input.now),
    locale: input.locale,
    storageModel: input.settings.storageModel,
    unclassifiedDrr: input.settings.unclassifiedDrr,
    kpis: input.kpis,
    groups: summary.groups,
    vms,
    stats,
    ignoredCount: input.rows.filter((r) => overrides.get(r.rowIndex)?.ignored).length,
    health: {
      totalVmsChecked: health.totalVmsChecked,
      findings: health.findings.map(({ titleKey, detailKey, remediationKey, ...f }) => ({
        ...f,
        cluster: f.cluster === NO_CLUSTER ? translate('concerns:no_cluster_label') : f.cluster,
        title: translate(titleKey),
        detail: translate(
          detailKey,
          detailParams({ ...f, titleKey, detailKey, remediationKey }, health),
        ),
        remediation: translate(remediationKey),
      })),
    },
    layout: { ...input.layout, constraints: input.constraints },
    logo: input.logo,
  }
}
