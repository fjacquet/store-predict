import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { IngestionError } from './errors'
import { parseXlsx } from './parseXlsx'
import { num, parseRvtools } from './rvtools'

type Sheets = Record<string, unknown[][]>
const build = (sheets: Sheets) => {
  const wb = XLSX.utils.book_new()
  for (const [n, aoa] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n)
  return parseXlsx(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
}
const VINFO_H = [
  'VM',
  'VM UUID',
  'Powerstate',
  'Template',
  'OS according to the VMware Tools',
  'Provisioned MiB',
  'In Use MiB',
]
const vinfo = (...rows: unknown[][]) => [VINFO_H, ...rows]

describe('parseRvtools', () => {
  it('vinfo_only_uses_vinfo_capacity', () => {
    const [r] = parseRvtools(
      build({ vInfo: vinfo(['a', 'u1', 'poweredOn', false, 'Linux', 10240, 4096]) }),
    )
    expect(r?.provisionedMib).toBe(10240)
    expect(r?.inUseMib).toBe(4096)
  })

  it('vpartition_wins_when_larger', () => {
    const [r] = parseRvtools(
      build({
        vInfo: vinfo(['a', 'u1', 'poweredOn', false, 'Linux', 10240, 10000]),
        vPartition: [
          ['VM', 'VM UUID', 'Capacity MiB', 'Consumed MiB'],
          ['a', 'u1', 8192, 1000],
          ['a', 'u1', 8192, 2000],
        ],
      }),
    )
    expect(r?.provisionedMib).toBe(16384)
    expect(r?.inUseMib).toBe(3000)
  })

  it('vpartition_same_filesystem_mounted_twice_counted_once', () => {
    const [r] = parseRvtools(
      build({
        vInfo: vinfo(['a', 'u1', 'poweredOn', false, 'Linux', 1, 1]),
        vPartition: [
          ['VM', 'VM UUID', 'Disk Key', 'Disk', 'Capacity MiB', 'Consumed MiB'],
          ['a', 'u1', 2000, '/', 8192, 1000],
          ['a', 'u1', 2000, '/sysroot', 8192, 1000],
          ['a', 'u1', 2000, '/var/lib/containers/x', 8192, 1000],
          ['a', 'u1', 2000, '/boot', 512, 100],
        ],
      }),
    )
    expect(r?.provisionedMib).toBe(8704)
    expect(r?.inUseMib).toBe(1100)
  })

  it('vpartition_identical_size_on_other_disk_or_vm_kept', () => {
    const rows = parseRvtools(
      build({
        vInfo: vinfo(
          ['a', 'u1', 'poweredOn', false, 'Linux', 1, 1],
          ['b', 'u2', 'poweredOn', false, 'Linux', 1, 1],
        ),
        vPartition: [
          ['VM', 'VM UUID', 'Disk Key', 'Disk', 'Capacity MiB', 'Consumed MiB'],
          ['a', 'u1', 2000, '/', 8192, 1000],
          ['a', 'u1', 2001, '/data', 8192, 1000],
          ['b', 'u2', 2000, '/', 8192, 1000],
        ],
      }),
    )
    expect(rows.map((r) => r.provisionedMib)).toEqual([16384, 8192])
  })

  it('vpartition_without_disk_key_dedups_on_capacity_and_consumed', () => {
    const [r] = parseRvtools(
      build({
        vInfo: vinfo(['a', 'u1', 'poweredOn', false, 'Linux', 1, 1]),
        vPartition: [
          ['VM', 'VM UUID', 'Disk', 'Capacity MiB', 'Consumed MiB'],
          ['a', 'u1', '/', 8192, 1000],
          ['a', 'u1', '/etc', 8192, 1000],
          ['a', 'u1', '/data', 8192, 3000],
        ],
      }),
    )
    expect(r?.provisionedMib).toBe(16384)
    expect(r?.inUseMib).toBe(4000)
  })

  it('in_use_capped_at_provisioned', () => {
    const [r] = parseRvtools(
      build({ vInfo: vinfo(['a', 'u1', 'poweredOn', false, 'Linux', 100, 500]) }),
    )
    expect(r?.inUseMib).toBe(100)
  })

  it('numeric_vm_name_becomes_string', () => {
    const [r] = parseRvtools(
      build({ vInfo: vinfo([1234, 'u1', 'poweredOn', false, 'Linux', 100, 50]) }),
    )
    expect(r?.vmName).toBe('1234')
  })

  it('powerstate_maps_is_powered_on', () => {
    const rows = parseRvtools(
      build({
        vInfo: vinfo(
          ['a', 'u1', 'poweredOn', false, 'L', 1, 1],
          ['b', 'u2', 'poweredOff', 'True', 'L', 1, 1],
        ),
      }),
    )
    expect(rows.map((r) => r.isPoweredOn)).toEqual([true, false])
    expect(rows.map((r) => r.isTemplate)).toEqual([false, true])
  })

  it('vdisk_sum_fallback_without_total_disk_capacity', () => {
    const [r] = parseRvtools(
      build({
        vInfo: vinfo(['a', 'u1', 'poweredOn', false, 'L', 100, 50]),
        vDisk: [
          ['VM', 'VM UUID', 'Capacity MiB'],
          ['a', 'u1', 5000],
          ['a', 'u1', 6000],
        ],
      }),
    )
    expect(r?.provisionedMib).toBe(11000)
  })

  it('total_disk_capacity_preferred_over_vdisk', () => {
    const [r] = parseRvtools(
      build({
        vInfo: [
          [...VINFO_H, 'Total disk capacity MiB'],
          ['a', 'u1', 'poweredOn', false, 'L', 100, 50, 7000],
        ],
        vDisk: [
          ['VM', 'VM UUID', 'Capacity MiB'],
          ['a', 'u1', 99999],
        ],
      }),
    )
    expect(r?.provisionedMib).toBe(7000)
  })

  it('name_join_fallback_without_vm_uuid', () => {
    const [r] = parseRvtools(
      build({
        vInfo: [
          ['VM', 'OS according to the VMware Tools', 'Provisioned MiB', 'In Use MiB'],
          ['a', 'L', 100, 50],
        ],
        vPartition: [
          ['VM', 'Capacity MiB', 'Consumed MiB'],
          ['a', 8000, 300],
        ],
      }),
    )
    expect(r?.provisionedMib).toBe(8000)
    expect(r?.inUseMib).toBe(300)
  })

  it('vpartition_zero_capacity_counts_as_found', () => {
    const [r] = parseRvtools(
      build({
        vInfo: vinfo(['a', 'u1', 'poweredOn', false, 'L', 1000, 900]),
        vPartition: [
          ['VM', 'VM UUID', 'Capacity MiB', 'Consumed MiB'],
          ['a', 'u1', 0, 500],
        ],
      }),
    )
    expect(r?.provisionedMib).toBe(1000)
    expect(r?.inUseMib).toBe(500)
  })

  it('missing_vinfo_throws', () => {
    expect(() => parseRvtools(build({ Other: [['x']] }))).toThrow(IngestionError)
    expect(() => parseRvtools(build({ Other: [['x']] }))).toThrow(/vInfo/)
  })
})

describe('num', () => {
  it.each([
    ['Infinity', 0],
    [Number.POSITIVE_INFINITY, 0],
    ['-5', 0],
    [-5, 0],
    ['0x10', 0],
    ['1e3', 1000],
    [' 12.5 ', 12.5],
    ['abc', 0],
    ['', 0],
    [null, 0],
    [7, 7],
  ])('num(%j) = %j', (input, out) => expect(num(input)).toBe(out))
})
