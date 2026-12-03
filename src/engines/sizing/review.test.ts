// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { VmRow } from '@/types'
import type { Verdict } from '../classify/classify'
import { calculate } from './calculate'
import { parseDrrCsv } from './drrTable'
import { defaultSettings, type VmOverride } from './effectiveDrr'
import { displayCategory, displaySubcategory, isReviewed, reviewKpis } from './review'

const table = parseDrrCsv(readFileSync(resolve(__dirname, '../../data/DRR.csv'), 'utf8'))
const s = defaultSettings(table)
const ora = { category: 'Database', subcategory: 'Oracle' }
const db2 = { category: 'Database', subcategory: 'DB2' }
const vRule: Verdict = { ...ora, ruleName: 'r', provenance: 'rule' }
const vUnc: Verdict = {
  category: 'Unknown (Reducible)',
  subcategory: 'Unknown (Reducible)',
  ruleName: 'u',
  provenance: 'unclassified',
}
const vm = (rowIndex: number, prov: number): VmRow =>
  ({ rowIndex, provisionedMib: prov, inUseMib: prov / 2 }) as VmRow

describe('displayCategory', () => {
  it('display_category_uses_lowest_drr_workload', () => {
    const file = { category: 'File', subcategory: 'General Purpose' }
    expect(displayCategory(vRule, { workloads: [file, db2] }, table)).toBe('Database')
    expect(table.ratio(db2)).toBeLessThan(table.ratio(file))
  })
  it('display_category_without_override_is_verdict', () => {
    expect(displayCategory(vRule, undefined, table)).toBe('Database')
    expect(displayCategory(vUnc, { workloads: [] }, table)).toBe('Unknown (Reducible)')
  })
})

describe('displaySubcategory', () => {
  it('uses_lowest_drr_workload_else_verdict', () => {
    const file = { category: 'File', subcategory: 'General Purpose' }
    expect(displaySubcategory(vRule, { workloads: [file, db2] }, table)).toBe('DB2')
    expect(displaySubcategory(vRule, undefined, table)).toBe('Oracle')
  })
})

describe('isReviewed', () => {
  it('is_reviewed_cases', () => {
    expect(isReviewed(undefined)).toBe(false)
    expect(isReviewed({ confirmed: true })).toBe(true)
    expect(isReviewed({ drr: 3 })).toBe(true)
    expect(isReviewed({ workloads: [] })).toBe(false)
    expect(isReviewed({ workloads: [ora] })).toBe(true)
    expect(isReviewed({ ignored: true })).toBe(true)
  })
})

describe('reviewKpis', () => {
  const run = (verdicts: Verdict[], ov: Array<[number, VmOverride]> = []) => {
    const vms = verdicts.map((_, i) => vm(i, (i + 1) * 100 + (i ? 100 : 0)))
    const vmap = new Map(verdicts.map((v, i) => [i, v]))
    const omap = new Map(ov)
    return reviewKpis(calculate(vms, vmap, omap, s, table), vmap, omap)
  }
  it('kpis_reviewed_pct', () => {
    const k = run([vRule, vRule], [[1, { confirmed: true }]])
    expect(k.provisionedMib).toBe(400)
    expect(k.reviewedMib).toBe(300)
    expect(k.reviewedPct).toBe(75)
    expect(k.vmCount).toBe(2)
    expect(k.effectiveDrr).toBe(5)
    expect(k.requiredMib).toBe(80)
  })
  it('kpis_unclassified_mib', () => {
    const k = run([vUnc, vUnc, vRule], [[1, { workloads: [ora] }]])
    expect(k.unclassifiedMib).toBe(100)
    expect(k.unclassifiedRequiredMib).toBe(100 / s.unclassifiedDrr)
  })
  it('kpis_picked_unknown_still_counts_as_unclassified', () => {
    const unk = { category: 'Unknown (Reducible)', subcategory: 'Unknown (Reducible)' }
    const k = run([vUnc, vRule], [[0, { workloads: [unk] }]])
    expect(k.unclassifiedMib).toBe(100)
  })
  it('kpis_empty_summary', () => {
    expect(run([])).toEqual({
      provisionedMib: 0,
      requiredMib: 0,
      effectiveDrr: 0,
      unclassifiedMib: 0,
      unclassifiedRequiredMib: 0,
      reviewedMib: 0,
      reviewedPct: 0,
      vmCount: 0,
    })
  })
})
