import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { IngestionError } from './errors'
import { parseXlsx } from './parseXlsx'
import { parseRvtools } from './rvtools'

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

  it('missing_vinfo_throws', () => {
    expect(() => parseRvtools(build({ Other: [['x']] }))).toThrow(IngestionError)
    expect(() => parseRvtools(build({ Other: [['x']] }))).toThrow(/vInfo/)
  })
})
