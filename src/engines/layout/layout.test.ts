import { describe, expect, it } from 'vitest'
import iopsCsv from '@/data/IOPS.csv?raw'
import type { VmRow } from '@/types'
import type { SizedVm, SizingSummary } from '../sizing/calculate'
import { parseIopsCsv } from './iops'
import { generateAllProposals } from './layout'
import {
  DEFAULT_CONSTRAINTS,
  type PlacementConstraints,
  usableCapacityMib,
  validateConstraints,
} from './models'
import { recommendStrategy } from './recommend'

const vm = (
  i: number,
  category: string,
  requiredMib: number,
  peakIops: number | null = null,
): SizedVm => ({
  vm: { rowIndex: i, provisionedMib: requiredMib, inUseMib: 0, peakIops } as VmRow,
  category,
  subcategory: category,
  drr: 1,
  requiredMib,
})
const summary = (vms: SizedVm[]): SizingSummary => ({
  vms,
  groups: [],
  totalVms: vms.length,
  totalProvisionedMib: 0,
  totalInUseMib: 0,
  totalRequiredMib: 0,
  weightedAvgDrr: 0,
})
const iops = new Map<string, number>([['Database/Database', 800]])
const gen = (vms: SizedVm[], c?: PlacementConstraints) =>
  generateAllProposals(summary(vms), iops, c)

describe('layout engine', () => {
  it('usable_capacity_applies_reserve_and_growth', () => {
    expect(usableCapacityMib(DEFAULT_CONSTRAINTS)).toBeCloseTo(4 * 1024 * 1024 * 0.85 * 0.8, 6)
  })
  it('oversized_vm_placed_alone_and_counted', () => {
    const u = usableCapacityMib(DEFAULT_CONSTRAINTS)
    const [c] = gen([vm(0, 'File', u + 1), vm(1, 'File', 10)])
    expect(c?.datastores.map((d) => d.name)).toEqual(['DS_CONSOL_OVER_01', 'DS_CONSOL_01'])
    expect(c?.metrics.oversizedVmCount).toBe(1)
  })
  it('default_iops_applied_only_without_perf_data', () => {
    const none = gen([vm(0, 'Database', 10)])[0]
    expect(none?.datastores[0]?.totalIops).toBe(800)
    const some = gen([vm(0, 'Database', 10, 7), vm(1, 'File', 10)])[0]
    expect(some?.datastores[0]?.totalIops).toBe(7)
    expect(gen([vm(0, 'Other', 10)])[0]?.datastores[0]?.totalIops).toBe(50)
  })
  it('uses_workload_iops_default_when_no_performance_data', () => {
    const real = parseIopsCsv(iopsCsv)
    const sized = (i: number, category: string, subcategory: string): SizedVm => ({
      ...vm(i, category, 10),
      subcategory,
    })
    const s = summary([
      sized(0, 'Database', 'Microsoft SQL'),
      sized(1, 'Unknown (Reducible)', 'Unknown (Reducible)'),
      sized(2, 'Nope', 'Missing'),
    ])
    const ds = generateAllProposals(s, real)[0]?.datastores ?? []
    // 500 (SQL) + 50 (Unknown) + 50 (not in CSV -> DEFAULT_IOPS_FALLBACK)
    expect(ds.reduce((a, d) => a + d.totalIops, 0)).toBe(600)
  })
  it('max_vms_per_ds_respected', () => {
    const c = { ...DEFAULT_CONSTRAINTS, maxVmsPerDs: 2 }
    const [p] = gen(
      [0, 1, 2, 3, 4].map((i) => vm(i, 'File', 10)),
      c,
    )
    expect(p?.datastores.map((d) => d.vmCount)).toEqual([2, 2, 1])
  })
  it('iops_headroom_uses_configured_budget', () => {
    const c = { ...DEFAULT_CONSTRAINTS, iopsBudgetPerDs: 20000 }
    const [p] = gen([vm(0, 'File', 10, 19000)], c)
    expect(p?.metrics.iopsHeadroomPct).toBeCloseTo(5)
  })
  it('empty_summary_gives_three_empty_proposals', () => {
    const ps = gen([])
    expect(ps.map((p) => p.strategy)).toEqual(['consolidation', 'performance', 'uniform'])
    for (const p of ps) {
      expect(p.datastores).toEqual([])
      expect(p.metrics.iopsHeadroomPct).toBe(100)
      expect(p.metrics.snapshotGranularityRating).toBe('fine')
    }
  })
  it('isolates_mission_critical_with_prefix_counters', () => {
    const p = gen([vm(0, 'Exchange', 10), vm(1, 'Exchange', 10), vm(2, 'File', 10, 6000)])[1]
    expect(p?.datastores.map((d) => d.name)).toEqual([
      'DS_EXCHANGE_01',
      'DS_EXCHANGE_02',
      'DS_ISOLATED_01',
    ])
  })
  it('tiers_hot_warm_cold', () => {
    const p = gen([vm(0, 'Database', 10, 1), vm(1, 'File', 10, 200), vm(2, 'File', 10, 5)])[1]
    expect(p?.datastores.map((d) => d.name)).toEqual(['DS_HOT_01', 'DS_WARM_01', 'DS_COLD_01'])
  })
  it('uniform_spreads_across_capacity_driven_count', () => {
    const u = usableCapacityMib(DEFAULT_CONSTRAINTS)
    const p = gen([vm(0, 'File', u * 0.6), vm(1, 'File', u * 0.6), vm(2, 'File', u * 0.1)])[2]
    expect(p?.datastores.map((d) => d.name)).toEqual(['DS_UNIFORM_01', 'DS_UNIFORM_02'])
  })
  it('recommend_single_category_is_consolidation', () => {
    expect(recommendStrategy(gen([vm(0, 'File', 10), vm(1, 'File', 10)]))).toBe('consolidation')
  })
  it('recommend_high_isolation_is_performance', () => {
    const ps = gen([vm(0, 'Exchange', 10), vm(1, 'File', 10, 1)])
    expect(ps[1]?.metrics.isolationScore).toBe(1)
    expect(recommendStrategy(ps)).toBe('performance')
  })
  it('recommend_empty_list_is_uniform', () => {
    expect(recommendStrategy([])).toBe('uniform')
  })
  it('validate_constraints_rejects_zero_vms_and_pct_ge_100', () => {
    expect(validateConstraints(DEFAULT_CONSTRAINTS)).toEqual(DEFAULT_CONSTRAINTS)
    expect(validateConstraints({ ...DEFAULT_CONSTRAINTS, maxVmsPerDs: 0 })).toBeNull()
    expect(validateConstraints({ ...DEFAULT_CONSTRAINTS, maxVmsPerDs: 501 })).toBeNull()
    expect(validateConstraints({ ...DEFAULT_CONSTRAINTS, maxVmsPerDs: 2.5 })).toBeNull()
    expect(validateConstraints({ ...DEFAULT_CONSTRAINTS, snapshotReservePct: 100 })).toBeNull()
    expect(validateConstraints({ ...DEFAULT_CONSTRAINTS, growthMarginPct: Number.NaN })).toBeNull()
  })
  it('parses_iops_csv', () => {
    const m = parseIopsCsv('Workload Category;IOPS Estimate\r\nA/B; 5 \r\nbad;x\r\n;3\r\n')
    expect([...m]).toEqual([['A/B', 5]])
  })
})
