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
      "CSV file does not appear to be a LiveOptics export. Expected columns like 'VM Name' or 'VM OS'.",
      `Found: ${JSON.stringify(columns.slice(0, 10))}`,
    )
  }
  if (e === 'xlsx') {
    if (!hasZipMagic(bytes))
      throw new IngestionError('File does not appear to be a valid .xlsx file')
    let sheetNames: string[]
    try {
      sheetNames = XLSX.read(bytes, { type: 'array', bookSheets: true }).SheetNames
    } catch (err) {
      throw new IngestionError(`Cannot open Excel file: ${name}. Is it a valid .xlsx?`, String(err))
    }
    if (sheetNames.includes('vInfo')) return 'rvtools'
    if (sheetNames.includes('VMs')) return 'liveoptics_xlsx'
    throw new IngestionError(
      "Excel file does not appear to be RVTools or LiveOptics. Expected a 'vInfo' or 'VMs' sheet.",
      `Found sheets: ${JSON.stringify(sheetNames.slice(0, 5))}`,
    )
  }
  throw new IngestionError(
    `Unsupported file type: .${e}. Please upload .xlsx (RVTools or LiveOptics) or .csv (LiveOptics).`,
  )
}
