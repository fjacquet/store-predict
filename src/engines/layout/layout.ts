import type { SizingSummary } from '../sizing/calculate'
import {
  type DatastoreRec,
  DEFAULT_CONSTRAINTS,
  DEFAULT_IOPS_FALLBACK,
  type LayoutMetrics,
  type LayoutProposal,
  type PlacementConstraints,
  type Strategy,
  usableCapacityMib,
  usableRatio,
} from './models'

// Port of layout_engine.py. VmRec mirrors the VMCalculation fields the layout uses.
interface VmRec {
  rowIndex: number
  category: string
  requiredMib: number
  peakIops: number
}

class Builder {
  assigned: VmRec[] = []
  used = 0
  iops = 0
  readonly name: string
  readonly raw: number
  readonly usable: number
  readonly oversized: boolean
  constructor(name: string, raw: number, usable: number, oversized = false) {
    this.name = name
    this.raw = raw
    this.usable = usable
    this.oversized = oversized
  }
  canFit(vm: VmRec, maxVms: number, budget: number): boolean {
    return (
      this.used + vm.requiredMib <= this.usable &&
      this.iops + vm.peakIops <= budget &&
      this.assigned.length < maxVms
    )
  }
  add(vm: VmRec): void {
    this.assigned.push(vm)
    this.used += vm.requiredMib
    this.iops += vm.peakIops
  }
  freeze(): DatastoreRec {
    return {
      name: this.name,
      oversized: this.oversized,
      rawCapacityMib: this.raw,
      usableCapacityMib: this.usable,
      vmRowIndexes: this.assigned.map((v) => v.rowIndex),
      usedCapacityMib: this.used,
      utilizationPct: this.usable > 0 ? (this.used / this.usable) * 100 : 0,
      totalIops: this.iops,
      vmCount: this.assigned.length,
      workloadTypes: [...new Set(this.assigned.map((v) => v.category))].sort(),
    }
  }
}

const pad = (n: number) => String(n).padStart(2, '0')
// Stable sort: ties keep input order with a (b - a) comparator.
const byDesc = (f: (v: VmRec) => number) => (a: VmRec, b: VmRec) => f(b) - f(a)

function overBins(vms: VmRec[], prefix: string, c: PlacementConstraints): Builder[] {
  const ratio = usableRatio(c)
  return vms.map((vm, i) => {
    const b = new Builder(
      `${prefix}_${pad(i + 1)}`,
      ratio > 0 ? vm.requiredMib / ratio : vm.requiredMib,
      vm.requiredMib,
      true,
    )
    b.add(vm)
    return b
  })
}

function bfdPlace(
  vms: VmRec[],
  c: PlacementConstraints,
  prefix: string,
  maxVmsOverride?: number,
): Builder[] {
  if (vms.length === 0) return []
  const maxVms = maxVmsOverride ?? c.maxVmsPerDs
  const usable = usableCapacityMib(c)
  const budget = c.iopsBudgetPerDs
  const normal = vms.filter((v) => v.requiredMib <= usable)
  const bins = overBins(
    vms.filter((v) => v.requiredMib > usable),
    `${prefix}_OVER`,
    c,
  )
  const score = (v: VmRec) =>
    Math.max(usable > 0 ? v.requiredMib / usable : 0, budget > 0 ? v.peakIops / budget : 0)
  let regular = 0
  for (const vm of [...normal].sort(byDesc(score))) {
    let best: Builder | null = null
    let bestRemaining = Number.POSITIVE_INFINITY
    for (const b of bins) {
      if (b.oversized) continue
      if (b.canFit(vm, maxVms, budget)) {
        const remaining = b.usable - b.used
        if (remaining < bestRemaining) {
          best = b
          bestRemaining = remaining
        }
      }
    }
    if (best) best.add(vm)
    else {
      regular++
      const nb = new Builder(`${prefix}_${pad(regular)}`, c.maxDsCapacityMib, usable)
      nb.add(vm)
      bins.push(nb)
    }
  }
  return bins
}

export function computeMetrics(
  ds: DatastoreRec[],
  iopsBudget: number = DEFAULT_CONSTRAINTS.iopsBudgetPerDs,
): LayoutMetrics {
  if (ds.length === 0)
    return {
      totalDsCount: 0,
      totalRawCapacityMib: 0,
      totalUsableCapacityMib: 0,
      totalUsedCapacityMib: 0,
      avgUtilizationPct: 0,
      minUtilizationPct: 0,
      maxUtilizationPct: 0,
      avgVmDensity: 0,
      maxVmDensity: 0,
      totalIopsPlaced: 0,
      maxIopsSingleDs: 0,
      iopsHeadroomPct: 100,
      isolationScore: 0,
      snapshotGranularityRating: 'fine',
      oversizedVmCount: 0,
    }
  const n = ds.length
  const sum = (f: (d: DatastoreRec) => number) => ds.reduce((t, d) => t + f(d), 0)
  const avgDensity = sum((d) => d.vmCount) / n
  const maxIops = Math.max(...ds.map((d) => d.totalIops))
  const utils = ds.map((d) => d.utilizationPct)
  return {
    totalDsCount: n,
    totalRawCapacityMib: sum((d) => d.rawCapacityMib),
    totalUsableCapacityMib: sum((d) => d.usableCapacityMib),
    totalUsedCapacityMib: sum((d) => d.usedCapacityMib),
    avgUtilizationPct: sum((d) => d.utilizationPct) / n,
    minUtilizationPct: Math.min(...utils),
    maxUtilizationPct: Math.max(...utils),
    avgVmDensity: avgDensity,
    maxVmDensity: Math.max(...ds.map((d) => d.vmCount)),
    totalIopsPlaced: sum((d) => d.totalIops),
    maxIopsSingleDs: maxIops,
    iopsHeadroomPct: maxIops < iopsBudget ? (1 - maxIops / iopsBudget) * 100 : 0,
    isolationScore: ds.filter((d) => d.workloadTypes.length <= 1).length / n,
    snapshotGranularityRating: avgDensity <= 3 ? 'fine' : avgDensity <= 10 ? 'medium' : 'coarse',
    oversizedVmCount: ds.filter((d) => d.oversized).reduce((t, d) => t + d.vmCount, 0),
  }
}

const proposal = (
  strategy: Strategy,
  builders: Builder[],
  c: PlacementConstraints,
): LayoutProposal => {
  const datastores = builders.map((b) => b.freeze())
  return { strategy, datastores, metrics: computeMetrics(datastores, c.iopsBudgetPerDs) }
}

const ISOLATION_CAPACITY_MIB = 2 * 1024 * 1024
const ISOLATION_IOPS = 5000

const isMissionCritical = (v: VmRec): boolean =>
  v.category.includes('SAP HANA') ||
  v.category.includes('Exchange') ||
  v.requiredMib > ISOLATION_CAPACITY_MIB ||
  v.peakIops > ISOLATION_IOPS

function tier(v: VmRec): 'HOT' | 'WARM' | 'COLD' {
  if (v.peakIops > 500 || v.category.startsWith('Database')) return 'HOT'
  return v.peakIops >= 100 && v.peakIops <= 500 ? 'WARM' : 'COLD'
}

function performance(vms: VmRec[], c: PlacementConstraints): LayoutProposal {
  const ratio = usableRatio(c)
  const isolated: Builder[] = []
  const counters = new Map<string, number>()
  const hot: VmRec[] = []
  const warm: VmRec[] = []
  const cold: VmRec[] = []
  for (const vm of vms) {
    if (!isMissionCritical(vm)) {
      ;({ HOT: hot, WARM: warm, COLD: cold })[tier(vm)].push(vm)
      continue
    }
    const k = vm.category
    const prefix = k.includes('HANA')
      ? 'DS_HANA'
      : k.includes('Exchange')
        ? 'DS_EXCHANGE'
        : k.includes('Oracle')
          ? 'DS_ORA'
          : 'DS_ISOLATED'
    const n = (counters.get(prefix) ?? 0) + 1
    counters.set(prefix, n)
    const b = new Builder(
      `${prefix}_${pad(n)}`,
      ratio > 0 ? vm.requiredMib / ratio : vm.requiredMib,
      vm.requiredMib,
    )
    b.add(vm)
    isolated.push(b)
  }
  return proposal(
    'performance',
    [
      ...isolated,
      ...bfdPlace(hot, c, 'DS_HOT', 10),
      ...bfdPlace(warm, c, 'DS_WARM'),
      ...bfdPlace(cold, c, 'DS_COLD'),
    ],
    c,
  )
}

function uniform(vms: VmRec[], c: PlacementConstraints): LayoutProposal {
  if (vms.length === 0) return proposal('uniform', [], c)
  const usable = usableCapacityMib(c)
  const budget = c.iopsBudgetPerDs
  const normal = vms.filter((v) => v.requiredMib <= usable)
  const bins = overBins(
    vms.filter((v) => v.requiredMib > usable),
    'DS_UNIFORM_OVER',
    c,
  )
  if (normal.length > 0) {
    const cap = normal.reduce((t, v) => t + v.requiredMib, 0)
    const iops = normal.reduce((t, v) => t + v.peakIops, 0)
    const count = Math.max(
      usable > 0 ? Math.ceil(cap / usable) : 1,
      budget > 0 ? Math.ceil(iops / budget) : 1,
      1,
    )
    const ubins: Builder[] = []
    for (let i = 1; i <= count; i++)
      ubins.push(new Builder(`DS_UNIFORM_${pad(i)}`, c.maxDsCapacityMib, usable))
    for (const vm of [...normal].sort(byDesc((v) => v.requiredMib))) {
      let least: Builder | null = null
      for (const b of ubins)
        if (b.used + vm.requiredMib <= b.usable && (!least || b.used < least.used)) least = b
      if (least) least.add(vm)
      else {
        const nb = new Builder(`DS_UNIFORM_${pad(ubins.length + 1)}`, c.maxDsCapacityMib, usable)
        nb.add(vm)
        ubins.push(nb)
      }
    }
    bins.push(...ubins)
  }
  return proposal('uniform', bins, c)
}

export const hasPerformanceData = (summary: SizingSummary): boolean =>
  summary.vms.some((s) => (s.vm.peakIops ?? 0) > 0)

export function generateAllProposals(
  summary: SizingSummary,
  iops: ReadonlyMap<string, number>,
  c: PlacementConstraints = DEFAULT_CONSTRAINTS,
): LayoutProposal[] {
  const hasPerf = hasPerformanceData(summary)
  // IOPS.csv keys are the full "Category/Subcategory" string (v11 looked up the category alone: bug).
  const vms: VmRec[] = summary.vms.map((s) => ({
    rowIndex: s.vm.rowIndex,
    category: s.category,
    requiredMib: s.requiredMib,
    peakIops: hasPerf
      ? (s.vm.peakIops ?? 0)
      : (iops.get(`${s.category}/${s.subcategory}`) ?? DEFAULT_IOPS_FALLBACK),
  }))
  return [
    proposal('consolidation', bfdPlace(vms, c, 'DS_CONSOL'), c),
    performance(vms, c),
    uniform(vms, c),
  ]
}
