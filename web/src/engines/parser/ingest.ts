import type { VmRow } from '@/types'
import { type DetectedFormat, decodeCsv, detectFormat } from './detect'
import { IngestionError } from './errors'
import { parseLiveopticsCsv, parseLiveopticsXlsx } from './liveoptics'
import { parseXlsx } from './parseXlsx'
import { parseRvtools } from './rvtools'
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
  fmt === 'rvtools'
    ? parseRvtools(parseXlsx(f.bytes))
    : fmt === 'liveoptics_xlsx'
      ? parseLiveopticsXlsx(parseXlsx(f.bytes))
      : parseLiveopticsCsv(decodeCsv(f.bytes))

export function ingest(files: InputFile[]): VmRow[] {
  if (files.length < 1 || files.length > 2) throw new IngestionError('Provide one or two files.')
  const inputs = files.map(unwrap)
  const fmts = inputs.map((f) => detectFormat(f.name, f.bytes))

  let rows: VmRow[]
  if (inputs.length === 1) {
    rows = parse(fmts[0] as DetectedFormat, inputs[0] as InputFile)
  } else {
    const rv = fmts.filter((f) => f === 'rvtools').length
    if (rv !== 1)
      throw new IngestionError(
        'Both files have the same format. Upload one RVTools and one LiveOptics file.',
      )
    throw new IngestionError('merge not implemented') // Task 7: mergeDualSources
  }
  return rows.filter((r) => !r.isTemplate).map((r, i) => ({ ...r, rowIndex: i }))
}
