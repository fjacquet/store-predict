import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { handleParse } from './handleParse'

const rvtools = (): ArrayBuffer => {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['VM', 'Template', 'OS according to the VMware Tools', 'Provisioned MiB', 'In Use MiB'],
      ['a', false, 'Linux', 1024, 10],
    ]),
    'vInfo',
  )
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

describe('handleParse', () => {
  it('rvtools_workbook_ok', () => {
    const res = handleParse({ kind: 'parse', files: [{ name: 'x.xlsx', bytes: rvtools() }] })
    expect(res.kind).toBe('ok')
    if (res.kind === 'ok') expect(res.rows).toHaveLength(1)
    if (res.kind === 'ok') expect(res.rows).toHaveLength(1)
  })

  it('garbage_bytes_error_with_ingestion_message', () => {
    const bytes = new TextEncoder().encode('%PDF-1.4 nope').buffer as ArrayBuffer
    const res = handleParse({ kind: 'parse', files: [{ name: 'x.xlsx', bytes }] })
    expect(res.kind).toBe('error')
    if (res.kind === 'error') expect(res.message.length).toBeGreaterThan(0)
  })
})
