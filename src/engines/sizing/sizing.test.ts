// @vitest-environment node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { VmRow } from '@/types'
import type { Verdict } from '../classify/classify'
import { calculate } from './calculate'
import { parseDrrCsv } from './drrTable'
import { defaultSettings, effectiveDrr, type VmOverride } from './effectiveDrr'

const csv = readFileSync(resolve(__dirname, '../../data/DRR.csv'), 'utf8')
const table = parseDrrCsv(csv)
const ora = { category: 'Database', subcategory: 'Oracle' }
const db2 = { category: 'Database', subcategory: 'DB2' }
const vOra: Verdict = { ...ora, ruleName: 'r', provenance: 'rule' }
const s = defaultSettings(table)

const vm = (rowIndex: number, prov: number): VmRow =>
  ({ rowIndex, provisionedMib: prov, inUseMib: prov / 2 }) as VmRow

describe('drrTable', () => {
  it('drr_csv_parses_bom_and_skips_junk', () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(table.ratio(ora)).toBe(5)
    expect(table.ratio({ category: 'VDI', subcategory: 'Instant Clone' })).toBe(1)
    expect(table.ratio({ category: 'x', subcategory: 'y' })).toBe(5)
    expect(table.entries.length).toBeGreaterThan(30)
  })
  it('handles quoted newlines, junk and whitespace', () => {
    const t = parseDrrCsv('h;h;h\n" A ";"x\ny";2\nJunk;;\n;;\nB;c;abc\n"Q;";"s""t";3\n')
    expect(t.entries).toEqual([
      { category: 'A', subcategory: 'x\ny', ratio: 2 },
      { category: 'Q;', subcategory: 's"t', ratio: 3 },
    ])
  })
})

describe('effectiveDrr', () => {
  it('manual_drr_wins_over_powervault', () => {
    expect(effectiveDrr(vOra, { drr: 3 }, { ...s, storageModel: 'powervault' }, table)).toBe(3)
  })
  it('storage models are flat', () => {
    expect(effectiveDrr(vOra, undefined, { ...s, storageModel: 'powervault' }, table)).toBe(1)
    expect(effectiveDrr(vOra, undefined, { ...s, storageModel: 'powerflex' }, table)).toBe(2)
  })
  it('multi_workload_takes_lowest', () => {
    expect(effectiveDrr(vOra, { workloads: [ora, db2] }, s, table)).toBe(table.ratio(db2))
    expect(table.ratio(db2)).toBe(1.5)
  })
  it('unclassified_uses_setting', () => {
    const v: Verdict = {
      category: 'Unknown (Reducible)',
      subcategory: 'Unknown (Reducible)',
      ruleName: 'd',
      provenance: 'unclassified',
    }
    expect(effectiveDrr(v, undefined, { ...s, unclassifiedDrr: 2.5 }, table)).toBe(2.5)
    expect(s.unclassifiedDrr).toBe(5)
  })
  it('picked_unknown_workload_uses_configured_unclassified_drr', () => {
    const unk = { category: 'Unknown (Reducible)', subcategory: 'Unknown (Reducible)' }
    const set = { ...s, unclassifiedDrr: 2 }
    expect(effectiveDrr(vOra, { workloads: [unk] }, set, table)).toBe(2)
    expect(effectiveDrr(vOra, { workloads: [unk, ora] }, set, table)).toBe(
      Math.min(2, table.ratio(ora)),
    )
  })
  it('override_workloads_beat_unclassified_drr', () => {
    const v: Verdict = {
      category: 'Unknown (Reducible)',
      subcategory: 'Unknown (Reducible)',
      ruleName: 'd',
      provenance: 'unclassified',
    }
    expect(effectiveDrr(v, { workloads: [db2] }, { ...s, unclassifiedDrr: 2.5 }, table)).toBe(1.5)
  })
  it('os_fallback_uses_table', () => {
    const v: Verdict = {
      category: 'Virtual Machines',
      subcategory: 'VMware / Hyper-V / KVM - No Database, File nor Email',
      ruleName: 'o',
      provenance: 'os_fallback',
    }
    expect(effectiveDrr(v, undefined, s, table)).toBe(5)
  })
  it('zero_manual_drr_is_unset', () => {
    expect(effectiveDrr(vOra, { drr: 0 }, s, table)).toBe(5)
  })
  it('infinite_manual_drr_is_unset', () => {
    expect(effectiveDrr(vOra, { drr: Number.POSITIVE_INFINITY }, s, table)).toBe(5)
  })
  it('non-positive result falls back to 5', () => {
    expect(
      effectiveDrr(
        vOra,
        undefined,
        { ...s, storageModel: 'powerstore' },
        parseDrrCsv('h\nDatabase;Oracle;-1\n'),
      ),
    ).toBe(5)
  })
})

describe('calculate', () => {
  const vms = [vm(0, 100), vm(1, 200), vm(2, 300)]
  const vs = new Map([0, 1, 2].map((i) => [i, vOra]))
  it('ignored_vm_excluded_from_totals', () => {
    const r = calculate(vms, vs, new Map<number, VmOverride>([[1, { ignored: true }]]), s, table)
    expect(r.totalVms).toBe(2)
    expect(r.totalProvisionedMib).toBe(400)
    expect(r.totalRequiredMib).toBe(80)
    expect(r.weightedAvgDrr).toBe(5)
  })
  it('groups_split_by_drr_within_category', () => {
    const r = calculate(vms, vs, new Map([[0, { drr: 2 }]]), s, table)
    expect(r.groups.map((g) => [g.category, g.drr, g.vmCount])).toEqual([
      ['Database', 2, 1],
      ['Database', 5, 2],
    ])
  })
  it('verdicts follow rowIndex, not position, for sorted/filtered vms', () => {
    const vOther: Verdict = {
      category: 'Database',
      subcategory: 'DB2',
      ruleName: 'r',
      provenance: 'rule',
    }
    const verdicts = new Map([
      [0, vOra],
      [1, vOra],
      [2, vOther],
    ])
    const r = calculate([vm(2, 300), vm(0, 100)], verdicts, new Map(), s, table)
    expect(r.vms.map((x) => [x.vm.rowIndex, x.drr])).toEqual([
      [2, table.ratio(db2)],
      [0, 5],
    ])
  })
  it('throws when a vm has no verdict', () => {
    expect(() => calculate([vm(7, 1)], new Map(), new Map(), s, table)).toThrow(/row 7/)
  })
  it('empty input yields zero average', () => {
    expect(calculate([], new Map(), new Map(), s, table).weightedAvgDrr).toBe(0)
  })
  it('category follows lowest-DRR override workload', () => {
    const file = { category: 'File', subcategory: 'General Purpose' }
    const r = calculate(
      [vm(0, 10)],
      new Map([[0, vOra]]),
      new Map([[0, { workloads: [file, db2] }]]),
      s,
      table,
    )
    expect(r.groups[0]?.category).toBe('Database')
  })
  it('category follows single override workload', () => {
    const r = calculate(
      [vm(0, 10)],
      new Map([[0, vOra]]),
      new Map([[0, { workloads: [{ category: 'Zed', subcategory: 'q' }] }]]),
      s,
      table,
    )
    expect(r.groups[0]?.category).toBe('Zed')
  })
})
