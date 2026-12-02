import type { VmRow } from '@/types'
import { type DetectedFormat, decodeCsv, detectFormat } from './detect'
import { IngestionError } from './errors'
import { parseLiveopticsCsv, parseLiveopticsXlsx } from './liveoptics'
import { mergeDualSources } from './merge'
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
    const [a, b] = inputs as [InputFile, InputFile]
    const [rvf, lof] = fmts[0] === 'rvtools' ? [a, b] : [b, a]
    rows = mergeDualSources(
      parse('rvtools', rvf),
      parse(fmts[0] === 'rvtools' ? (fmts[1] as DetectedFormat) : (fmts[0] as DetectedFormat), lof),
    )
  }
  return rows.filter((r) => !r.isTemplate).map((r, i) => ({ ...r, rowIndex: i }))
}
