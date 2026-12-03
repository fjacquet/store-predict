import { describe, expect, it } from 'vitest'
import type { VmRow } from '@/types'
import { runHealthChecks } from './healthChecks'

const vm = (i: number, o: Partial<VmRow> = {}): VmRow => ({
  rowIndex: i,
  vmName: `vm${i}`,
  osName: 'Linux',
  numCpus: 2,
  memoryMib: 4096,
  provisionedMib: 1000,
  inUseMib: 500,
  datacenter: 'dc',
  cluster: 'c1',
  isTemplate: false,
  isPoweredOn: true,
  sourceFormat: 'rvtools',
  vmDescription: '',
  vmFolder: '',
  hwVersion: 0,
  toolsStatus: '',
  peakIops: null,
  avgIops: null,
  peakThroughputMbs: null,
  avgThroughputMbs: null,
  peakLatencyMs: null,
  avgReadLatencyMs: null,
  avgWriteLatencyMs: null,
  iops8kEquivalent: null,
  ...o,
})
const many = (n: number, o: (i: number) => Partial<VmRow> = () => ({})) =>
  Array.from({ length: n }, (_, i) => vm(i, o(i)))
const cat = () => 'Virtual Machines'
const ids = (v: VmRow[], c: (i: number) => string = cat) =>
  runHealthChecks(v, c).findings.map((f) => f.checkId)

describe('runHealthChecks', () => {
  it('empty_input_has_no_data', () => {
    const r = runHealthChecks([], cat)
    expect(r).toEqual({ findings: [], totalVmsChecked: 0, hasData: false, iopsBudget: 100_000 })
  })
  it('clean data yields nothing and filters inactive VMs', () => {
    const v = [...many(3), vm(3, { isTemplate: true, osName: '' }), vm(4, { isPoweredOn: false })]
    const r = runHealthChecks(v, cat)
    expect(r.totalVmsChecked).toBe(3)
    expect(r.findings).toEqual([])
  })
  it('missing_os / zero_provisioned / cpu / ram', () => {
    const v = many(3, (i) =>
      i === 0 ? { osName: '  ', provisionedMib: 0, numCpus: 0, memoryMib: 0 } : {},
    )
    expect(ids(v)).toEqual([
      'data_quality.missing_os',
      'data_quality.zero_provisioned',
      'data_quality.missing_cpu',
      'data_quality.missing_ram',
    ])
  })
  it('powered_off_ratio_over_30pct_is_info', () => {
    const mk = (off: number) => many(10, (i) => ({ isPoweredOn: i >= off }))
    expect(ids(mk(3))).toEqual([])
    const f = runHealthChecks(mk(4), cat).findings
    expect(f[0]).toMatchObject({
      checkId: 'data_quality.high_powered_off_ratio',
      severity: 'info',
      affectedCount: 4,
      affectedVms: [],
    })
  })
  it('unknown_ratio_over_25pct_is_warning', () => {
    const mk = () => many(4)
    const run = (u: number) =>
      runHealthChecks(mk(), (i) => (i < u ? 'Unknown (Reducible)' : 'Databases')).findings
    expect(run(1)).toEqual([])
    expect(run(2)[0]).toMatchObject({
      checkId: 'sizing_risk.high_unknown_ratio',
      severity: 'warning',
      affectedCount: 2,
      titleKey: 'concerns:health.high_unknown_ratio.title',
      detailKey: 'concerns:health.high_unknown_ratio.detail',
      remediationKey: 'concerns:remediation.high_unknown_ratio',
    })
  })
  it('large_unknown_over_1tib', () => {
    const TIB = 1024 * 1024
    const run = (p: number) =>
      ids(
        many(10, (i) => (i === 0 ? { provisionedMib: p } : {})),
        (i) => (i === 0 ? 'Unknown (Reducible)' : 'X'),
      )
    expect(run(TIB - 1)).toEqual([])
    expect(run(TIB)).toEqual(['sizing_risk.large_unknown_vms'])
  })
  it('iops_budget_exceeded', () => {
    const run = (p: number | null) => ids(many(3, (i) => (i === 0 ? { peakIops: p } : {})))
    expect(run(100000)).toEqual([])
    expect(run(null)).toEqual([])
    expect(run(100001)).toEqual(['sizing_risk.iops_budget_exceeded'])
  })
  it('iops_budget_uses_configured_budget', () => {
    const v = many(3, (i) => (i === 0 ? { peakIops: 25000 } : {}))
    const r = runHealthChecks(v, cat, undefined, 20000)
    expect(r.findings.map((f) => f.checkId)).toEqual(['sizing_risk.iops_budget_exceeded'])
    expect(r.iopsBudget).toBe(20000)
  })
  it('peakIopsOf override is used', () => {
    const r = runHealthChecks(many(3), cat, (i) => (i === 1 ? 200000 : 0))
    expect(r.findings.map((f) => f.checkId)).toEqual(['sizing_risk.iops_budget_exceeded'])
  })
  it('no_cluster', () => {
    expect(ids(many(3, (i) => (i === 0 ? { cluster: ' ' } : {})))).toContain(
      'best_practice.no_cluster',
    )
  })
  it('hw_version_below_14_is_critical_per_cluster, sorted by cluster', () => {
    const v = many(9, (i) => ({
      cluster: i < 3 ? 'b' : i < 6 ? 'a' : 'c',
      hwVersion: i < 3 ? 13 : i < 6 ? 15 : 17,
    }))
    const f = runHealthChecks(v, cat).findings
    expect(f.map((x) => [x.checkId, x.severity, x.cluster])).toEqual([
      ['best_practice.old_hw_version', 'warning', 'a'],
      ['best_practice.very_old_hw_version', 'critical', 'b'],
    ])
  })
  it('hw_version sentinel 0 never flagged; no-cluster label', () => {
    expect(ids(many(3, () => ({ hwVersion: 0 })))).toEqual([])
    const f = runHealthChecks(
      many(3, () => ({ cluster: '', hwVersion: 10 })),
      cat,
    ).findings
    expect(f.find((x) => x.checkId === 'best_practice.very_old_hw_version')?.cluster).toBe(
      '(No Cluster)',
    )
  })
  it('small_cluster_ha', () => {
    const v = [
      ...many(2),
      ...many(3).map((_x, i) => vm(10 + i, { cluster: 'big' })),
      vm(20, { cluster: '' }),
    ]
    const f = runHealthChecks(v, cat).findings.filter(
      (x) => x.checkId === 'best_practice.small_cluster_ha',
    )
    expect(f).toHaveLength(1)
    expect(f[0]).toMatchObject({ cluster: 'c1', affectedCount: 2 })
  })
  it('tools_status', () => {
    expect(ids(many(3))).toEqual([])
    const v = many(4, (i) => ({
      toolsStatus: i === 0 ? 'toolsNotInstalled' : i === 1 ? 'toolsNotRunning' : 'toolsOk',
    }))
    expect(runHealthChecks(v, cat).findings.map((f) => [f.checkId, f.severity])).toEqual([
      ['best_practice.tools_not_installed', 'critical'],
      ['best_practice.tools_not_running', 'warning'],
    ])
  })
  it('affected_vms_capped_at_5', () => {
    const f = runHealthChecks(
      many(8, () => ({ osName: '' })),
      cat,
    ).findings[0]
    expect(f?.affectedCount).toBe(8)
    expect(f?.affectedVms).toEqual(['vm0', 'vm1', 'vm2', 'vm3', 'vm4'])
  })

  const hwFindings = (v: VmRow[]) =>
    runHealthChecks(v, cat)
      .findings.filter((f) => f.checkId.endsWith('hw_version'))
      .map((f) => [f.checkId, f.cluster, f.affectedCount])
  it('hw boundaries: 14 old, 16 old, 17 fine', () => {
    expect(hwFindings(many(3, () => ({ hwVersion: 14 })))).toEqual([
      ['best_practice.old_hw_version', 'c1', 3],
    ])
    expect(hwFindings(many(3, () => ({ hwVersion: 16 })))).toEqual([
      ['best_practice.old_hw_version', 'c1', 3],
    ])
    expect(hwFindings(many(3, () => ({ hwVersion: 17 })))).toEqual([])
  })
  it('hw mixed 13 and 15 gives only critical; hw 0 ignored within cluster', () => {
    const hw = [13, 15, 0]
    expect(hwFindings(many(3, (i) => ({ hwVersion: hw[i] as number })))).toEqual([
      ['best_practice.very_old_hw_version', 'c1', 1],
    ])
  })
  it('cluster with only hw 0 is skipped while another has data', () => {
    const v = many(6, (i) => ({ cluster: i < 3 ? 'a' : 'b', hwVersion: i < 3 ? 0 : 10 }))
    expect(hwFindings(v)).toEqual([['best_practice.very_old_hw_version', 'b', 3]])
  })
  it('clusters sort by code point, (No Cluster) in place', () => {
    const cl = ['a', 'B', '']
    const v = many(3, (i) => ({ cluster: cl[i] as string, hwVersion: 10 }))
    expect(hwFindings(v).map((f) => f[1])).toEqual(['(No Cluster)', 'B', 'a'])
  })
  it('key pattern for every check id', () => {
    const v = [
      ...many(10, (i) => ({
        osName: '',
        provisionedMib: i === 0 ? 1024 * 1024 : 0,
        numCpus: 0,
        memoryMib: 0,
        cluster: i < 2 ? 'x' : '',
        hwVersion: i < 2 ? 10 : 0,
        peakIops: 200000,
        toolsStatus: i === 0 ? 'toolsNotInstalled' : 'toolsNotRunning',
      })),
      ...many(10, () => ({ isPoweredOn: false })).map((x, i) => ({ ...x, rowIndex: 10 + i })),
    ]
    const f = runHealthChecks(v, () => 'Unknown (Reducible)').findings
    const hw2 = runHealthChecks(
      many(3, () => ({ hwVersion: 15 })),
      cat,
    ).findings
    const all = [...f, ...hw2]
    expect(new Set(all.map((x) => x.checkId)).size).toBe(14)
    for (const x of all) {
      const n = x.checkId.split('.')[1]
      expect(x.titleKey).toBe(`concerns:health.${n}.title`)
      expect(x.detailKey).toBe(`concerns:health.${n}.detail`)
      expect(x.remediationKey).toBe(`concerns:remediation.${n}`)
    }
  })
})
