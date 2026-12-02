import type { ExportModel, ExportStrings } from '@/engines/export/model'
import { buildPptx } from '@/engines/export/pptx/builder'
import { buildXlsx } from '@/engines/export/xlsx/builder'
import { fileStem } from '@/engines/session/sessionFile'

export interface ExportRequest {
  kind: 'pptx' | 'xlsx'
  model: ExportModel
  strings: ExportStrings
}
export type ExportResponse =
  | { kind: 'ok'; bytes: ArrayBuffer; filename: string }
  | { kind: 'error'; code: 'build_failed' }

// generatedAt is a local YYYY-MM-DD: rebuild it as a local date (new Date(iso) would read it as UTC).
function localDate(iso: string): Date {
  const [y = 0, m = 1, d = 1] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d)
}

const BUILDERS = { pptx: buildPptx, xlsx: buildXlsx }

// Pure dispatcher (testable without a Worker). Never returns the thrown message: it may name VMs.
export async function handleExport(
  req: ExportRequest,
  builders: Record<ExportRequest['kind'], typeof buildPptx | typeof buildXlsx> = BUILDERS,
): Promise<ExportResponse> {
  try {
    const bytes = await builders[req.kind](req.model, req.strings)
    const stem = fileStem(req.model.projectName, localDate(req.model.generatedAt))
    return { kind: 'ok', bytes, filename: `storepredict-${stem}.${req.kind}` }
  } catch {
    return { kind: 'error', code: 'build_failed' }
  }
}
