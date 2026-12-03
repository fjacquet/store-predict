import * as XLSX from 'xlsx'
import type { SourceFormat } from '@/types'
import { IngestionError } from './errors'

export type DetectedFormat = Exclude<SourceFormat, 'merged'>

const XLSX_MAGIC = [0x50, 0x4b, 0x03, 0x04] // PK\x03\x04 (validation.py)

export const hasZipMagic = (b: Uint8Array): boolean =>
  b.length >= 4 && XLSX_MAGIC.every((m, i) => b[i] === m)

const ext = (name: string): string =>
  name.includes('.') ? (name.split('.').pop() as string).toLowerCase() : ''

/** UTF-8 (BOM stripped), falling back to latin1 — mirrors utf-8-sig / utf-8 / latin-1. */
export function decodeCsv(bytes: Uint8Array): string {
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    text = new TextDecoder('latin1').decode(bytes)
  }
  return text.replace(/^\uFEFF/, '')
}

export function detectFormat(name: string, bytes: Uint8Array): DetectedFormat {
  const e = ext(name)
  if (e === 'csv') {
    const header = decodeCsv(bytes).split(/\r?\n/, 1)[0] ?? ''
    const columns = header.split(',').map((c) => c.trim().replace(/^"|"$/g, '').trim())
    if (columns.includes('VM Name') || columns.includes('VM OS')) return 'liveoptics_csv'
    throw new IngestionError(
      'csv_not_liveoptics',
      {},
      `Found: ${JSON.stringify(columns.slice(0, 10))}`,
    )
  }
  if (e === 'xlsx') {
    if (!hasZipMagic(bytes)) throw new IngestionError('xlsx_invalid')
    let sheetNames: string[]
    try {
      sheetNames = XLSX.read(bytes, { type: 'array', bookSheets: true }).SheetNames
    } catch (err) {
      throw new IngestionError('xlsx_open_failed', { name }, String(err))
    }
    if (sheetNames.includes('vInfo')) return 'rvtools'
    if (sheetNames.includes('VMs')) return 'liveoptics_xlsx'
    throw new IngestionError(
      'xlsx_unknown',
      {},
      `Found sheets: ${JSON.stringify(sheetNames.slice(0, 5))}`,
    )
  }
  throw new IngestionError('unsupported_type', { ext: e })
}
