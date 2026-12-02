import { IngestionError } from '@/engines/parser/errors'
import { ingest } from '@/engines/parser/ingest'
import type { VmRow } from '@/types'

export interface ParseRequest {
  kind: 'parse'
  files: { name: string; bytes: ArrayBuffer }[]
}
export type ParseResponse = { kind: 'ok'; rows: VmRow[] } | { kind: 'error'; message: string }

// Pure so it is testable without a Worker. Only IngestionError text (never VM names) is returned.
export function handleParse(req: ParseRequest): ParseResponse {
  try {
    const rows = ingest(req.files.map((f) => ({ name: f.name, bytes: new Uint8Array(f.bytes) })))
    return { kind: 'ok', rows }
  } catch (e) {
    return {
      kind: 'error',
      message: e instanceof IngestionError ? e.message : 'Could not read the file.',
    }
  }
}
