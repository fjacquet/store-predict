import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { buildExportStrings } from '@/app/export/exportStrings'
import type { ExportModel, ExportVm } from '../model'
import { model, TIB } from '../pptx/model.test-util'
import { buildXlsx } from './builder'

const S = buildExportStrings('en')
const T = (k: string): string => S[k] ?? `MISSING:${k}`
const read = (m: ExportModel) => XLSX.read(buildXlsx(m, S), { type: 'array' })
const rows = (wb: XLSX.WorkBook, name: string) =>
  XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name] as XLSX.WorkSheet, { header: 1 })

const vm = (o: Partial<ExportVm> = {}): ExportVm => ({
  rowIndex: 0,
  iops8kEquivalent: 25,
  name: 'vm1',
  os: 'Windows',
  cluster: 'c1',
  datacenter: 'dc',
  category: 'Database',
  subcategory: 'SQL',
  provenance: 'rule',
  ruleName: 'sql',
  provisionedMib: 2048,
  inUseMib: 1024,
  drr: 4,
  requiredMib: 512,
  peakIops: 100,
  avgIops: 50,
  peakThroughputMbs: 3,
  reviewed: true,
  ...o,
})

describe('buildXlsx', () => {
  it('sheets_in_python_order_and_localized', () => {
    const wb = read(model({ vms: [vm()] }))
    expect(wb.SheetNames).toEqual([
      T('sheet.summary'),
      T('sheet.breakdown'),
      T('sheet.vm_detail'),
      T('sheet.layout'),
      T('sheet.findings'),
    ])
    const de = buildExportStrings('de')
    const wbDe = XLSX.read(buildXlsx(model({ vms: [vm()] }, 'de'), de), { type: 'array' })
    expect(wbDe.SheetNames[0]).toBe(de['sheet.summary'])
    expect(wbDe.SheetNames.every((n) => n.length <= 31)).toBe(true)
  })

  it('vm_detail_keeps_every_row_for_10000_vms', () => {
    const vms = Array.from({ length: 10_000 }, (_, i) => vm({ name: `vm${i}` }))
    const wb = read(model({ vms }))
    expect(rows(wb, T('sheet.vm_detail'))).toHaveLength(10_001)
  })

  it('formula_leads_are_stored_as_quoted_text', () => {
    const evil = "=cmd|' /C calc'!A0"
    const wb = read(model({ vms: [vm({ name: evil, os: '+1', cluster: '@x', category: '-y' })] }))
    const ws = wb.Sheets[T('sheet.vm_detail')] as XLSX.WorkSheet
    expect(ws.A2?.t).toBe('s')
    expect(ws.A2?.v).toBe(`'${evil}`)
    const [, r] = rows(wb, T('sheet.vm_detail'))
    expect(r?.slice(0, 5)).toEqual([`'${evil}`, "'+1", 'dc', "'@x", "'-y"])
  })

  it('required_capacity_is_numeric_and_equals_model', () => {
    const wb = read(model({ vms: [vm({ requiredMib: 1536 })] }))
    const ws = wb.Sheets[T('sheet.vm_detail')] as XLSX.WorkSheet
    const hdr = rows(wb, T('sheet.vm_detail'))[0] as string[]
    const col = XLSX.utils.encode_col(hdr.indexOf(T('table.required_gib')))
    expect(ws[`${col}2`]?.t).toBe('n')
    expect(ws[`${col}2`]?.v).toBe(1.5)
    const bk = wb.Sheets[T('sheet.breakdown')] as XLSX.WorkSheet
    expect(bk.F2?.t).toBe('n')
    expect(bk.F2?.v).toBe(6 * 1024)
  })

  it('vm_detail_has_reviewed_column', () => {
    const wb = read(model({ vms: [vm({ reviewed: false })] }))
    const [h, r] = rows(wb, T('sheet.vm_detail')) as string[][]
    expect(h?.at(-1)).toBe(T('table.reviewed'))
    expect(r?.at(-1)).toBe(T('table.no'))
  })

  it('no_findings_no_findings_sheet', () => {
    const m = model({ vms: [vm()] })
    const wb = read({ ...m, health: { ...m.health, findings: [] } })
    expect(wb.SheetNames).not.toContain(T('sheet.findings'))
  })

  it('layout_lists_three_strategies_flags_recommended_and_p3r4_note', () => {
    const m = model({ vms: [vm()] })
    const flat = (w: XLSX.WorkBook) => rows(w, T('sheet.layout')).flat().join('|')
    const withPerf = flat(read(m))
    expect(withPerf).toContain(`${T('strategy.uniform')} (${T('strategy.recommended')})`)
    expect(withPerf).toContain(T('strategy.consolidation'))
    expect(withPerf).toContain(T('metric.total_iops'))
    expect(withPerf).not.toContain(T('layout.no_perf_note'))
    const noPerf = flat(read({ ...m, layout: { ...m.layout, hasPerformanceData: false } }))
    expect(noPerf).toContain(T('layout.no_perf_note'))
    const ws = read(m).Sheets[T('sheet.layout')] as XLSX.WorkSheet
    const raw = rows(read(m), T('sheet.layout')).findIndex((r) =>
      String(r[0]).startsWith(T('metric.raw_capacity')),
    )
    expect(ws[`B${raw + 1}`]?.v).toBe(8)
  })

  it('empty_model_is_valid_with_summary_only', () => {
    const m = model()
    const wb = read({
      ...m,
      vms: [],
      groups: [],
      health: { ...m.health, findings: [] },
      layout: { ...m.layout, proposals: [] },
    })
    expect(wb.SheetNames).toEqual([T('sheet.summary')])
  })

  it('summary_numbers_are_numeric_gib', () => {
    const wb = read(model({ vms: [vm()] }))
    const ws = wb.Sheets[T('sheet.summary')] as XLSX.WorkSheet
    const r = rows(wb, T('sheet.summary'))
    const i = r.findIndex((x) => String(x[0]).startsWith(T('kpi.required_capacity')))
    expect(ws[`B${i + 1}`]?.t).toBe('n')
    expect(ws[`B${i + 1}`]?.v).toBe((10 * TIB) / 1024)
  })

  it('layout_lists_each_vm_under_its_datastore', () => {
    const m = model({
      vms: [vm({ rowIndex: 1, name: 'a' }), vm({ rowIndex: 2, name: '=b', category: 'VDI' })],
    })
    const ds = (name: string, idx: number[]) => ({
      name,
      oversized: false,
      rawCapacityMib: TIB,
      usableCapacityMib: TIB,
      vmRowIndexes: idx,
      usedCapacityMib: TIB,
      utilizationPct: 50,
      totalIops: 1,
      vmCount: idx.length,
      workloadTypes: ['x'],
    })
    const [p0, ...rest] = m.layout.proposals
    if (!p0) throw new Error('fixture')
    const wb = read({
      ...m,
      layout: {
        ...m.layout,
        proposals: [{ ...p0, datastores: [ds('ds1', [1, 99]), ds('ds2', [2])] }, ...rest],
      },
    })
    const names = rows(wb, T('sheet.layout')).map((r) => r[0])
    const i1 = names.indexOf('ds1')
    expect(names.slice(i1, i1 + 4)).toEqual(['ds1', '  a', 'ds2', "  '=b"])
    const r = rows(wb, T('sheet.layout'))[i1 + 3] as unknown[]
    expect(r[6]).toBe('VDI')
  })

  it('findings_sorted_by_severity_then_check_id_with_category', () => {
    const f = (checkId: string, severity: 'critical' | 'warning' | 'info') => ({
      checkId,
      severity,
      affectedCount: 1,
      affectedVms: [],
      cluster: 'c',
      title: checkId,
      detail: '',
      remediation: '',
    })
    const m = model({ vms: [vm()] })
    const wb = read({
      ...m,
      health: {
        ...m.health,
        findings: [
          f('sizing_risk.b', 'info'),
          f('data_quality.z', 'warning'),
          f('best_practice.a', 'critical'),
          f('data_quality.a', 'warning'),
        ],
      },
    })
    const r = rows(wb, T('sheet.findings')).slice(1)
    expect(r.map((x) => x[0])).toEqual([
      'best_practice.a',
      'data_quality.a',
      'data_quality.z',
      'sizing_risk.b',
    ])
    expect(r[0]?.[2]).toBe(T('findings.category_best_practice'))
  })

  it('iops_8k_in_vm_detail_and_summary', () => {
    const wb = read(model({ vms: [vm({ iops8kEquivalent: 25 }), vm({ iops8kEquivalent: 5 })] }))
    const hdr = rows(wb, T('sheet.vm_detail'))[0] as string[]
    expect(hdr).toContain(T('table.iops_8k'))
    const sum = rows(wb, T('sheet.summary')).find((x) => x[0] === T('kpi.total_iops_8k'))
    expect(sum?.[1]).toBe(30)
  })

  it.each(['fr', 'de', 'it'] as const)('every_builder_key_resolves_in_%s', (loc) => {
    const en = buildExportStrings('en')
    const l = buildExportStrings(loc)
    const keys = [
      ...Object.keys(en).filter((k) =>
        /^(sheet|table|kpi|metric|rating|strategy|ds|layout|findings|severity|provenance|model)\./.test(
          k,
        ),
      ),
      'report_title',
    ]
    const same = keys.filter((k) => l[k] === k)
    expect(same).toEqual([])
    expect(keys.filter((k) => l[k] === undefined)).toEqual([])
  })
})
