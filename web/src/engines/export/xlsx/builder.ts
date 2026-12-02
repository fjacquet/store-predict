import * as XLSX from 'xlsx'
import type { ExportModel, ExportStrings } from '../model'

// Stub (Task 4 replaces the body): one empty sheet.
export function buildXlsx(_model: ExportModel, _strings: ExportStrings): ArrayBuffer {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[]]), 'Sheet1')
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}
