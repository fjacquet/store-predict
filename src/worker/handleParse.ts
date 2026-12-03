import { type IngestionCode, IngestionError, type IngestionParams } from '@/engines/parser/errors'
import { ingest } from '@/engines/parser/ingest'
import type { VmRow } from '@/types'

export interface ParseRequest {
  kind: 'parse'
  files: { name: string; bytes: ArrayBuffer }[]
}
export type ParseResponse =
  | { kind: 'ok'; rows: VmRow[]; duplicatesIgnored: number }
  | { kind: 'error'; code: IngestionCode; params: IngestionParams }
  | { kind: 'error'; code: 'read_failed' } // non-IngestionError

// Pure so it is testable without a Worker. Only an error code and its params (never VM data) are returned.
export function handleParse(req: ParseRequest): ParseResponse {
  try {
    const r = ingest(req.files.map((f) => ({ name: f.name, bytes: new Uint8Array(f.bytes) })))
    return { kind: 'ok', rows: r.rows, duplicatesIgnored: r.duplicatesIgnored }
  } catch (e) {
    return e instanceof IngestionError
      ? { kind: 'error', code: e.code, params: e.params }
      : { kind: 'error', code: 'read_failed' }
  }
}
