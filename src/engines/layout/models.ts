export interface PlacementConstraints {
  maxDsCapacityMib: number
  maxVmsPerDs: number
  iopsBudgetPerDs: number
  snapshotReservePct: number
  growthMarginPct: number
}
export const DEFAULT_CONSTRAINTS: PlacementConstraints = {
  maxDsCapacityMib: 4 * 1024 * 1024,
  maxVmsPerDs: 25,
  iopsBudgetPerDs: 100_000,
  snapshotReservePct: 15,
  growthMarginPct: 20,
}
export const DEFAULT_IOPS_FALLBACK = 50

export const usableRatio = (c: PlacementConstraints): number =>
  (1 - c.snapshotReservePct / 100) * (1 - c.growthMarginPct / 100)
export const usableCapacityMib = (c: PlacementConstraints): number =>
  c.maxDsCapacityMib * usableRatio(c)

export interface DatastoreRec {
  name: string
  oversized: boolean
  rawCapacityMib: number
  usableCapacityMib: number
  vmRowIndexes: number[]
  usedCapacityMib: number
  utilizationPct: number
  totalIops: number
  vmCount: number
  workloadTypes: string[]
}
export interface LayoutMetrics {
  totalDsCount: number
  totalRawCapacityMib: number
  totalUsableCapacityMib: number
  totalUsedCapacityMib: number
  avgUtilizationPct: number
  minUtilizationPct: number
  maxUtilizationPct: number
  avgVmDensity: number
  maxVmDensity: number
  totalIopsPlaced: number
  maxIopsSingleDs: number
  iopsHeadroomPct: number
  isolationScore: number
  snapshotGranularityRating: 'fine' | 'medium' | 'coarse'
  oversizedVmCount: number
}
export type Strategy = 'consolidation' | 'performance' | 'uniform'
export interface LayoutProposal {
  strategy: Strategy
  datastores: DatastoreRec[]
  metrics: LayoutMetrics
}

export function validateConstraints(c: PlacementConstraints): PlacementConstraints | null {
  const pct = (p: number) => Number.isFinite(p) && p >= 0 && p < 100
  const ok =
    Number.isFinite(c.maxDsCapacityMib) &&
    c.maxDsCapacityMib > 0 &&
    Number.isInteger(c.maxVmsPerDs) &&
    c.maxVmsPerDs >= 1 &&
    c.maxVmsPerDs <= 500 &&
    Number.isFinite(c.iopsBudgetPerDs) &&
    c.iopsBudgetPerDs > 0 &&
    pct(c.snapshotReservePct) &&
    pct(c.growthMarginPct)
  return ok ? c : null
}
