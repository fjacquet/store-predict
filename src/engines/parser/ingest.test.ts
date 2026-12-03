import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { detectFormat } from './detect'
import { IngestionError } from './errors'
import { ingest } from './ingest'
import { extractLiveopticsFromZip } from './zip'

const book = (sheets: Record<string, unknown[][]>) => {
  const wb = XLSX.utils.book_new()
  for (const [n, aoa] of Object.entries(sheets))
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), n)
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
}
const LO = {
  VMs: [
    ['VM Name', 'VM OS', 'Virtual Disk Size (MiB)', 'Guest VM Disk Used (MiB)'],
    ['a', 'Linux', 1024, 10],
  ],
}
const RV = {
  vInfo: [
    ['VM', 'Template', 'Provisioned MiB', 'In Use MiB'],
    ['a', false, 1024, 10],
  ],
}
const LO_NAME = 'LiveOptics_1_VMWARE_01_01_2025.xlsx'

describe('detectFormat', () => {
  it('xlsx_with_vinfo_is_rvtools', () => expect(detectFormat('x.xlsx', book(RV))).toBe('rvtools'))
  it('xlsx_with_vms_is_liveoptics', () =>
    expect(detectFormat('x.xlsx', book(LO))).toBe('liveoptics_xlsx'))
  it('csv_with_vm_name_header_is_liveoptics_csv', () =>
    expect(detectFormat('x.csv', strToU8('\uFEFFVM Name,VM OS\na,b\n'))).toBe('liveoptics_csv'))
  it('pdf_bytes_rejected', () =>
    expect(() => detectFormat('x.xlsx', strToU8('%PDF-1.4 ....'))).toThrow(IngestionError))
  it('unknown_csv_header_rejected', () =>
    expect(() => detectFormat('x.csv', strToU8('a,b\n'))).toThrow(IngestionError))
})

describe('extractLiveopticsFromZip', () => {
  it('prefers_canonical_member', () => {
    const z = zipSync({ 'other.xlsx': book(RV), [`d/${LO_NAME}`]: book(LO) })
    expect(extractLiveopticsFromZip(z).name).toBe(`d/${LO_NAME}`)
  })
  it('falls_back_to_first_xlsx', () =>
    expect(
      extractLiveopticsFromZip(zipSync({ 'a.txt': strToU8('x'), 'b.xlsx': book(RV) })).name,
    ).toBe('b.xlsx'))
  it('zip_skips_appledouble_stubs', () => {
    const z = zipSync({
      [`__MACOSX/d/._${LO_NAME}`]: strToU8('stub'),
      [`d/._${LO_NAME}`]: strToU8('stub'),
      [`d/${LO_NAME}`]: book(LO),
    })
    expect(extractLiveopticsFromZip(z).name).toBe(`d/${LO_NAME}`)
  })
  it('zip_pattern_anchored_on_basename', () => {
    const z = zipSync({ 'plain.xlsx': book(LO), [`x${LO_NAME}`]: book(RV) })
    expect(extractLiveopticsFromZip(z).name).toBe('plain.xlsx')
  })
  it('zip_member_with_dotdot_rejected', () =>
    expect(() => extractLiveopticsFromZip(zipSync({ '../evil.xlsx': book(LO) }))).toThrow(
      /Invalid archive member/,
    ))
  it('zip_over_uncompressed_limit_rejected', () => {
    const z = zipSync({ 'big.bin': [new Uint8Array(101 * 1024 * 1024), { level: 0 }] })
    expect(() => extractLiveopticsFromZip(z)).toThrow(/100 MB limit/)
  })
  it('zip_without_liveoptics_member_rejected', () =>
    expect(() => extractLiveopticsFromZip(zipSync({ 'a.txt': strToU8('x') }))).toThrow(
      /No xlsx file/,
    ))
})

describe('ingest', () => {
  const rvBook = (rows: [string, string, number][]) =>
    book({
      vInfo: [
        [
          'VM',
          'VM UUID',
          'Template',
          'OS according to the VMware Tools',
          'Provisioned MiB',
          'In Use MiB',
        ],
        ...rows.map(([n, u, p]) => [n, u, false, 'Linux', p, 1]),
      ],
    })
  const RV2 = {
    vInfo: [
      ['VM', 'Template', 'OS according to the VMware Tools', 'Provisioned MiB', 'In Use MiB'],
      ['a', false, 'Linux', 1024, 10],
    ],
  }
  const f = (n: string, bytes: Uint8Array) => ({ name: n, bytes })
  it('two_rvtools_concatenated', () => {
    const r = ingest([
      f('a.xlsx', rvBook([['a', 'u1', 100]])),
      f('b.xlsx', rvBook([['b', 'u2', 200]])),
    ])
    expect(r.rows.map((x) => x.vmName)).toEqual(['a', 'b'])
    expect(r.duplicatesIgnored).toBe(0)
  })
  it('duplicate_uuid_keeps_first_file_row', () => {
    const r = ingest([
      f('a.xlsx', rvBook([['vm', 'u1', 100]])),
      f(
        'b.xlsx',
        rvBook([
          ['vm', 'u1', 999],
          ['x', 'u3', 5],
        ]),
      ),
    ])
    expect(r.rows.map((x) => [x.vmName, x.provisionedMib])).toEqual([
      ['vm', 100],
      ['x', 5],
    ])
    expect(r.duplicatesIgnored).toBe(1)
  })
  it('same_name_different_uuid_both_kept', () => {
    const r = ingest([
      f('a.xlsx', rvBook([['vm', 'u1', 1]])),
      f('b.xlsx', rvBook([['vm', 'u2', 2]])),
    ])
    expect(r.rows).toHaveLength(2)
    expect(r.duplicatesIgnored).toBe(0)
  })
  it('same_name_different_uuid_with_liveoptics_counts_iops_once', () => {
    const lo = book({
      VMs: [
        ['VM Name', 'VM OS', 'Virtual Disk Size (MiB)', 'Guest VM Disk Used (MiB)'],
        ['web01', 'Linux', 1024, 10],
      ],
      'VM Performance': [
        ['VM Name', 'Peak IOPS'],
        ['web01', 500],
      ],
    })
    const r = ingest([
      f('a.xlsx', rvBook([['web01', 'u1', 1]])),
      f('b.xlsx', rvBook([['web01', 'u2', 2]])),
      f('l.xlsx', lo),
    ])
    expect(r.rows).toHaveLength(2)
    expect(r.rows.filter((x) => x.peakIops !== null)).toHaveLength(1)
    expect(r.rows.reduce((a, x) => a + (x.peakIops ?? 0), 0)).toBe(500)
  })
  it('same_rvtools_file_twice_counts_every_vm_once', () => {
    const bytes = rvBook([
      ['a', 'u1', 1],
      ['b', 'u2', 2],
    ])
    const single = ingest([f('a.xlsx', bytes)])
    const twice = ingest([f('a.xlsx', bytes), f('b.xlsx', bytes)])
    expect(twice.rows).toEqual(single.rows)
    expect(twice.duplicatesIgnored).toBe(single.rows.length)
  })
  it('no_uuid_column_keeps_all_rows', () => {
    const r = ingest([f('a.xlsx', book(RV2)), f('b.xlsx', book(RV2))])
    expect(r.rows).toHaveLength(2)
    expect(r.duplicatesIgnored).toBe(0)
  })
  it('liveoptics_joins_across_all_rvtools', () => {
    const lo = book({
      VMs: [
        ['VM Name', 'VM OS', 'Virtual Disk Size (MiB)', 'Guest VM Disk Used (MiB)'],
        ['b', 'Linux', 1024, 10],
      ],
      'VM Performance': [
        ['VM Name', 'Peak IOPS'],
        ['b', 77],
      ],
    })
    const r = ingest([
      f('a.xlsx', rvBook([['a', 'u1', 1]])),
      f('b.xlsx', rvBook([['b', 'u2', 2]])),
      f('l.xlsx', lo),
    ])
    expect(r.rows.map((x) => [x.vmName, x.peakIops])).toEqual([
      ['a', null],
      ['b', 77],
    ])
  })
  it('three_rvtools_plus_liveoptics_zip', () => {
    const z = zipSync({ [LO_NAME]: book(LO) })
    const r = ingest([
      f('a.xlsx', rvBook([['p', 'u1', 1]])),
      f('b.xlsx', rvBook([['q', 'u2', 1]])),
      f('c.xlsx', rvBook([['r', 'u3', 1]])),
      f('x.zip', z),
    ])
    expect(r.rows).toHaveLength(4)
  })
  it('five_rvtools_rejected', () => {
    const five = [1, 2, 3, 4, 5].map((i) => f(`${i}.xlsx`, rvBook([[`v${i}`, `u${i}`, 1]])))
    expect(() => ingest(five)).toThrow(/1 to 5 files/)
  })
  it('two_liveoptics_rejected', () =>
    expect(() =>
      ingest([f('r.xlsx', book(RV)), f('l.xlsx', book(LO)), f('l2.xlsx', book(LO))]),
    ).toThrow(/at most one LiveOptics/))
  it('rvtools_plus_liveoptics_merged_in_either_order_templates_filtered', () => {
    const rv = book({
      vInfo: [
        ['VM', 'Template', 'OS according to the VMware Tools', 'Provisioned MiB', 'In Use MiB'],
        ['a', false, 'Linux', 1024, 10],
        ['t', true, 'Linux', 1, 1],
      ],
    })
    const files = [
      { name: 'r.xlsx', bytes: rv },
      { name: 'l.xlsx', bytes: book(LO) },
    ]
    for (const f of [files, [...files].reverse()]) {
      const { rows } = ingest(f)
      expect(rows.map((r) => [r.vmName, r.rowIndex, r.sourceFormat, r.inUseMib])).toEqual([
        ['a', 0, 'merged', 10],
      ])
    }
  })
  it('templates_filtered_and_rowindex_contiguous', () => {
    const rv = book({
      vInfo: [
        ['VM', 'Template', 'OS according to the VMware Tools', 'Provisioned MiB', 'In Use MiB'],
        ['a', false, 'Linux', 1, 1],
        ['t', true, 'Linux', 1, 1],
        ['c', false, 'Linux', 1, 1],
      ],
    })
    const { rows } = ingest([{ name: 'r.xlsx', bytes: rv }])
    expect(rows.map((r) => [r.vmName, r.rowIndex])).toEqual([
      ['a', 0],
      ['c', 1],
    ])
  })
  it('csv_latin1_fallback', () => {
    const bytes = Uint8Array.from([
      ...strToU8('VM Name,VM OS,Virtual Disk Size (MiB),Guest VM Disk Used (MiB)\nca'),
      0xe9,
      ...strToU8(',Linux,1024,5\n'),
    ])
    expect(ingest([{ name: 'x.csv', bytes }]).rows[0]?.vmName).toBe('caé')
  })
  it('zip_is_unwrapped', () => {
    const z = zipSync({ [LO_NAME]: book(LO) })
    expect(ingest([{ name: 'x.zip', bytes: z }]).rows).toHaveLength(1)
  })
})
