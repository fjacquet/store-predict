import {
  DEFAULT_CONSTRAINTS,
  type LayoutMetrics,
  type LayoutProposal,
  type Strategy,
} from '../../layout/models'
import type { ExportLocale, ExportModel } from '../model'

export const TIB = 1024 * 1024
const metrics = (n: number): LayoutMetrics => ({
  totalDsCount: n,
  totalRawCapacityMib: 8 * TIB,
  totalUsableCapacityMib: 6 * TIB,
  totalUsedCapacityMib: 4 * TIB,
  avgUtilizationPct: 66.7,
  minUtilizationPct: 50,
  maxUtilizationPct: 80,
  avgVmDensity: 5.5,
  maxVmDensity: 9,
  totalIopsPlaced: 12345,
  maxIopsSingleDs: 4000,
  iopsHeadroomPct: 40,
  isolationScore: 0.8,
  snapshotGranularityRating: 'medium',
  oversizedVmCount: 0,
})
const proposal = (strategy: Strategy, n: number): LayoutProposal => ({
  strategy,
  datastores: [],
  metrics: metrics(n),
})

export function model(o: Partial<ExportModel> = {}, locale: ExportLocale = 'en'): ExportModel {
  return {
    projectName: 'Acme',
    generatedAt: '2026-12-02',
    locale,
    storageModel: 'powerstore',
    unclassifiedDrr: 5,
    kpis: {
      provisionedMib: 40 * TIB,
      requiredMib: 10 * TIB,
      effectiveDrr: 4,
      unclassifiedMib: 2 * TIB,
      unclassifiedRequiredMib: 0.4 * TIB,
      reviewedMib: 20 * TIB,
      reviewedPct: 50,
      vmCount: 120,
    },
    groups: [
      {
        category: 'Database',
        drr: 5,
        vmCount: 20,
        provisionedMib: 30 * TIB,
        inUseMib: 20 * TIB,
        requiredMib: 6 * TIB,
      },
      {
        category: 'Database',
        drr: 3,
        vmCount: 5,
        provisionedMib: 2 * TIB,
        inUseMib: TIB,
        requiredMib: TIB,
      },
      {
        category: 'VDI',
        drr: 2,
        vmCount: 95,
        provisionedMib: 8 * TIB,
        inUseMib: 4 * TIB,
        requiredMib: 4 * TIB,
      },
    ],
    vms: [],
    stats: {
      totalCpus: 480,
      totalMemoryMib: 2 * TIB,
      avgVmCpus: 4,
      avgVmMemoryMib: 17000,
      avgVmSizeMib: 350000,
      largestVmName: 'big',
      largestVmProvisionedMib: TIB,
      hasPerformanceData: true,
      totalAvgIops: 1000,
      maxVmPeakIops: 500,
      maxVmPeakIopsName: 'hot',
      peakThroughputMbs: 100,
    },
    ignoredCount: 0,
    health: {
      totalVmsChecked: 120,
      findings: [
        {
          checkId: 'a',
          severity: 'warning',
          affectedCount: 3,
          affectedVms: [],
          cluster: 'c',
          title: 'Old tools',
          detail: '',
          remediation: '',
        },
        {
          checkId: 'b',
          severity: 'critical',
          affectedCount: 1,
          affectedVms: [],
          cluster: 'c',
          title: 'Snapshots',
          detail: '',
          remediation: '',
        },
      ],
    },
    layout: {
      proposals: [proposal('consolidation', 3), proposal('performance', 5), proposal('uniform', 4)],
      recommended: 'uniform',
      hasPerformanceData: true,
      constraints: DEFAULT_CONSTRAINTS,
    },
    logo: null,
    ...o,
  }
}
