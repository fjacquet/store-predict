import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { parseXlsx } from './parseXlsx'

describe('parseXlsx', () => {
  it('duplicate_headers_first_column_wins', () => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.aoa_to_sheet([
        ['H', 'H'],
        ['first', 'second'],
      ]),
      'S',
    )
    const out = parseXlsx(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer)
    expect(out.sheets.get('S')?.rows[0]).toEqual({ H: 'first' })
  })
})
