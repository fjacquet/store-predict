import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { VmRow } from '@/types'
import type { Verdict } from '../classify/classify'
import { runHealthChecks } from '../health/healthChecks'
import { DEFAULT_CONSTRAINTS } from '../layout/models'
import { calculate } from '../sizing/calculate'
import { parseDrrCsv } from '../sizing/drrTable'
import { defaultSettings, type VmOverride } from '../sizing/effectiveDrr'
import { reviewKpis } from '../sizing/review'
import { buildExportModel } from './model'

const table = parseDrrCsv(readFileSync(resolve(__dirname, '../../data/DRR.csv'), 'utf8'))
const settings = defaultSettings(table)
const ora = { category: 'Database', subcategory: 'Oracle' }
const db2 = { category: 'Database', subcategory: 'DB2' }
const rule = (): Verdict => ({ ...ora, ruleName: 'r', provenance: 'rule' })
const vm = (rowIndex: number, o: Partial<VmRow> = {}): VmRow =>
  ({
    rowIndex,
    vmName: `vm${rowIndex}`,
    osName: 'linux',
    provisionedMib: 100 * (rowIndex + 1),
    inUseMib: 10,
    datacenter: 'dc',
    cluster: 'c1',
    isPoweredOn: true,
    isTemplate: false,
    numCpus: 2,
    memoryMib: 1024,
    peakIops: null,
    ...o,
  }) as VmRow

function build(overrides: Map<number, VmOverride>, rows: VmRow[]) {
  const verdicts = new Map(rows.map((r) => [r.rowIndex, rule()]))
  const summary = calculate(rows, verdicts, overrides, settings, table)
  const cat = new Map(summary.vms.map((s) => [s.vm.rowIndex, s.category]))
  const health = runHealthChecks(
    summary.vms.map((s) => s.vm),
    (i) => cat.get(i) ?? '',
  )
  const kpis = reviewKpis(summary, verdicts, overrides)
  const model = buildExportModel({
    rows,
    summary,
    kpis,
    verdicts,
    overrides,
    settings,
    table,
    health,
    layout: { proposals: [], recommended: 'uniform', hasPerformanceData: false },
    constraints: DEFAULT_CONSTRAINTS,
    projectName: 'P',
    locale: 'fr',
    now: new Date('2026-12-02T10:00:00Z'),
    logo: null,
    translate: (k, o) => `T(${k}${o ? JSON.stringify(o) : ''})`,
  })
  return { model, summary, health, kpis }
}

describe('buildExportModel', () => {
  const rows = [vm(0), vm(1), vm(2, { cluster: '', osName: '' })]

  it('vms_sorted_provisioned_desc_ignored_excluded_and_counted', () => {
    const { model, kpis } = build(new Map([[1, { ignored: true }]]), rows)
    expect(model.vms.map((v) => v.name)).toEqual(['vm2', 'vm0'])
    expect(model.ignoredCount).toBe(1)
    expect(model.kpis).toBe(kpis)
    expect(model.generatedAt).toBe('2026-12-02')
  })

  it('numbers_equal_the_summary', () => {
    const { model, summary } = build(new Map(), rows)
    expect(model.groups).toBe(summary.groups)
    const s0 = summary.vms.find((s) => s.vm.rowIndex === 0)
    const v0 = model.vms.find((v) => v.name === 'vm0')
    expect(v0?.drr).toBe(s0?.drr)
    expect(v0?.requiredMib).toBe(s0?.requiredMib)
    expect(v0?.provisionedMib).toBe(100)
    expect(v0?.peakIops).toBeNull()
  })

  it('manual_provenance_category_and_reviewed_with_override_workloads', () => {
    const { model } = build(new Map([[0, { workloads: [db2] }]]), rows)
    const v0 = model.vms.find((v) => v.name === 'vm0')
    expect(v0).toMatchObject({
      provenance: 'manual',
      subcategory: 'DB2',
      reviewed: true,
      category: 'Database',
    })
    expect(model.vms.find((v) => v.name === 'vm1')).toMatchObject({
      provenance: 'rule',
      subcategory: 'Oracle',
      reviewed: false,
    })
  })

  it('health_findings_translated_via_passed_translate', () => {
    const { model, health } = build(new Map(), rows)
    expect(health.findings.length).toBeGreaterThan(0)
    const f = model.health.findings[0]
    const src = health.findings[0]
    expect(f?.title).toBe(`T(${src?.titleKey})`)
    expect(f?.detail).toBe(
      `T(${src?.detailKey}${JSON.stringify({ count: src?.affectedCount, pct: Math.round(((src?.affectedCount ?? 0) / health.totalVmsChecked) * 100), budget: health.iopsBudget })})`,
    )
    expect(f?.remediation).toBe(`T(${src?.remediationKey})`)
    expect(f).not.toHaveProperty('titleKey')
    expect(model.health.totalVmsChecked).toBe(health.totalVmsChecked)
    expect(model.health.findings.some((x) => x.cluster === '(No Cluster)')).toBe(false)
  })

  it('stats_mirror_calculation_py', () => {
    const r = [
      vm(0, { numCpus: 2, memoryMib: 1000, peakIops: 10, avgIops: 5, peakThroughputMbs: 3 }),
      vm(1, { numCpus: 4, memoryMib: 3000, peakIops: 90, avgIops: 7, peakThroughputMbs: 8 }),
    ]
    const { model } = build(new Map(), r)
    expect(model.stats).toMatchObject({
      totalCpus: 6,
      totalMemoryMib: 4000,
      avgVmCpus: 3,
      avgVmMemoryMib: 2000,
      avgVmSizeMib: 150,
      largestVmName: 'vm1',
      largestVmProvisionedMib: 200,
      hasPerformanceData: true,
      totalAvgIops: 12,
      maxVmPeakIops: 90,
      maxVmPeakIopsName: 'vm1',
      peakThroughputMbs: 8,
    })
    expect(model.vms.find((v) => v.name === 'vm0')).toMatchObject({
      avgIops: 5,
      peakThroughputMbs: 3,
    })
    expect(build(new Map(), rows).model.stats).toMatchObject({
      hasPerformanceData: false,
      maxVmPeakIops: 0,
      maxVmPeakIopsName: '',
    })
  })
})
