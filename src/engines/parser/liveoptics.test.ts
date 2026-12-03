import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseLiveopticsCsv, parseLiveopticsXlsx } from './liveoptics'
import { parseXlsx } from './parseXlsx'

type Sheets = Record<string, unknown[][]>
const build = (sheets: Sheets) => {
  const wb = XLSX.utils.book_new()
  for (const [n, aoa] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n)
  return parseXlsx(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
}
const VMS_H = ['VM Name', 'VM OS', 'Virtual Disk Size (MiB)', 'Guest VM Disk Used (MiB)']
const vms = (...rows: unknown[][]) => [VMS_H, ...rows]
const PERF_H = ['VM Name', 'Peak IOPS', 'Average IOPS', 'Max KB/sec', 'Average KB/sec']

describe('parseLiveopticsXlsx', () => {
  it('vm_disks_sum_overrides_vms_sheet', () => {
    const [r] = parseLiveopticsXlsx(
      build({
        VMs: vms(['a', 'Linux', 102400, 50]),
        'VM Disks': [
          ['VM Name', 'Capacity (MiB)', 'Used (MiB)'],
          ['a', 102400, 10],
          ['a', 102400, 20],
          ['a', 102400, 30],
        ],
      }),
    )
    expect(r?.provisionedMib).toBe(307200)
    expect(r?.inUseMib).toBe(60)
  })

  it('vm_disks_with_blank_mob_id_join_by_name', () => {
    const H = ['VM Name', 'MOB ID', 'VM OS', 'Virtual Disk Size (MiB)', 'Guest VM Disk Used (MiB)']
    const rows = parseLiveopticsXlsx(
      build({
        VMs: [H, ['a', 'm1', 'L', 1, 1], ['b', 'm2', 'L', 1, 1], ['c', null, 'L', 7, 1]],
        'VM Disks': [
          ['VM Name', 'MOB ID', 'Capacity (MiB)', 'Used (MiB)'],
          ['a', 'm1', 100, 1],
          ['b', null, 200, 2],
        ],
      }),
    )
    expect(rows.map((r) => r.provisionedMib)).toEqual([100, 200, 7])
  })

  it('missing_vm_disks_keeps_vms_sheet', () => {
    const [r] = parseLiveopticsXlsx(build({ VMs: vms(['a', 'Linux', 102400, 50]) }))
    expect(r?.provisionedMib).toBe(102400)
    expect(r?.inUseMib).toBe(50)
  })

  it('performance_joined_by_name', () => {
    const rows = parseLiveopticsXlsx(
      build({
        VMs: vms(['a', 'L', 1, 1], ['b', 'L', 1, 1]),
        'VM Performance': [PERF_H, ['a', 1200, 300, 2048, 1024]],
      }),
    )
    expect(rows[0]?.peakIops).toBe(1200)
    expect(rows[0]?.peakThroughputMbs).toBe(2)
    expect(rows[0]?.avgThroughputMbs).toBe(1)
    expect(rows[0]?.iops8kEquivalent).toBe(128)
    expect(rows[1]?.peakIops).toBeNull()
  })

  it('missing_performance_sheet_yields_nulls', () => {
    const [r] = parseLiveopticsXlsx(build({ VMs: vms(['a', 'L', 1, 1]) }))
    expect(r?.peakIops).toBeNull()
    expect(r?.iops8kEquivalent).toBeNull()
  })

  it('missing_vms_sheet_throws', () => {
    expect(() => parseLiveopticsXlsx(build({ Other: [['x']] }))).toThrow(/VMs/)
  })
})

describe('parseLiveopticsCsv', () => {
  const H = 'VM Name,VM OS,Virtual Disk Size (MiB),Guest VM Disk Used (MiB)'
  it('csv_with_bom_parses', () => {
    const [r] = parseLiveopticsCsv(`﻿${H}\na,Linux,1024,512\n`)
    expect(r?.vmName).toBe('a')
    expect(r?.provisionedMib).toBe(1024)
    expect(r?.sourceFormat).toBe('liveoptics_csv')
  })
  it('csv_leading_zero_name_kept', () => {
    expect(parseLiveopticsCsv(`${H}\n0123,Linux,1,1\n`)[0]?.vmName).toBe('0123')
  })
  it('csv_date_like_name_kept', () => {
    expect(parseLiveopticsCsv(`${H}\n2024-01-05,Linux,1,1\n`)[0]?.vmName).toBe('2024-01-05')
  })
})
