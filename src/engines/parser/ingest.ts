import type { VmRow } from '@/types'
import { type DetectedFormat, decodeCsv, detectFormat } from './detect'
import { IngestionError } from './errors'
import { parseLiveopticsCsv, parseLiveopticsXlsx } from './liveoptics'
import { mergeDualSources } from './merge'
import { parseXlsx } from './parseXlsx'
import { parseRvtoolsKeyed } from './rvtools'
import { extractLiveopticsFromZip } from './zip'

export interface InputFile {
  name: string
  bytes: Uint8Array
}

const unwrap = (f: InputFile): InputFile =>
  f.name.toLowerCase().endsWith('.zip')
    ? (({ bytes, name }) => ({ bytes, name }))(extractLiveopticsFromZip(f.bytes))
    : f

const parse = (fmt: DetectedFormat, f: InputFile): VmRow[] =>
  fmt === 'liveoptics_xlsx'
    ? parseLiveopticsXlsx(parseXlsx(f.bytes))
    : parseLiveopticsCsv(decodeCsv(f.bytes))

export interface IngestResult {
  rows: VmRow[]
  duplicatesIgnored: number
}

export function ingest(files: InputFile[]): IngestResult {
  if (files.length < 1 || files.length > 5) throw new IngestionError('file_count')
  const inputs = files.map(unwrap)
  const fmts = inputs.map((f) => detectFormat(f.name, f.bytes))
  const rvIdx = fmts.flatMap((f, i) => (f === 'rvtools' ? [i] : []))
  const loIdx = fmts.flatMap((f, i) => (f === 'rvtools' ? [] : [i]))
  if (rvIdx.length > 4) throw new IngestionError('file_count')
  if (loIdx.length > 1 || (rvIdx.length === 0 && files.length > 1))
    throw new IngestionError('same_format')

  const seen = new Set<string>()
  let duplicatesIgnored = 0
  const rvRows = rvIdx.flatMap((i) =>
    parseRvtoolsKeyed(parseXlsx((inputs[i] as InputFile).bytes))
      .filter((k) => !k.row.isTemplate)
      .filter((k) => {
        if (!k.uuid) return true
        if (seen.has(k.uuid)) {
          duplicatesIgnored++
          return false
        }
        seen.add(k.uuid)
        return true
      })
      .map((k) => k.row),
  )
  const loI = loIdx[0]
  const loRows =
    loI === undefined ? null : parse(fmts[loI] as DetectedFormat, inputs[loI] as InputFile)
  const rows = loRows ? (rvIdx.length ? mergeDualSources(rvRows, loRows) : loRows) : rvRows
  return {
    rows: rows.filter((r) => !r.isTemplate).map((r, i) => ({ ...r, rowIndex: i })),
    duplicatesIgnored,
  }
}
