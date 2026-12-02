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
  reviewed: boolean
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
      const v = verdicts.get(s.vm.rowIndex) as Verdict
      const o = overrides.get(s.vm.rowIndex)
      return {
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
        reviewed: isReviewed(o),
      }
    })
    .sort((a, b) => b.provisionedMib - a.provisionedMib)
  return {
    projectName: input.projectName,
    generatedAt: input.now.toISOString().slice(0, 10),
    locale: input.locale,
    storageModel: input.settings.storageModel,
    unclassifiedDrr: input.settings.unclassifiedDrr,
    kpis: input.kpis,
    groups: summary.groups,
    vms,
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
