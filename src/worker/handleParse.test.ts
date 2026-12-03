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
    if (res.kind === 'ok') {
      expect(res.rows).toHaveLength(1)
      expect(res.duplicatesIgnored).toBe(0)
    }
  })

  it('garbage_bytes_error_with_ingestion_code', () => {
    const bytes = new TextEncoder().encode('%PDF-1.4 nope').buffer as ArrayBuffer
    const res = handleParse({ kind: 'parse', files: [{ name: 'x.xlsx', bytes }] })
    expect(res.kind).toBe('error')
    expect(res).toEqual({ kind: 'error', code: 'xlsx_invalid', params: {} })
  })

  it('non_ingestion_failure_returns_read_failed_code', () => {
    const res = handleParse({ kind: 'parse', files: undefined as never })
    expect(res).toEqual({ kind: 'error', code: 'read_failed' })
  })
})
