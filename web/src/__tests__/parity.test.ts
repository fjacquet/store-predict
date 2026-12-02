// @vitest-environment node
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseLiveopticsCsv, parseLiveopticsXlsx } from '@/engines/parser/liveoptics'
import { parseXlsx } from '@/engines/parser/parseXlsx'
import { parseRvtools } from '@/engines/parser/rvtools'
import type { VmRow } from '@/types'

interface GoldenVm {
  i: number
  h: string
  prov: number
  inuse: number
}
interface Golden {
  inputs: string[]
  vms: GoldenVm[]
}

const root = resolve(__dirname, '../..')
const goldenPath = (n: string) => resolve(root, 'golden', `${n}.json`)
const loadCase = (n: string) => {
  const g = JSON.parse(readFileSync(goldenPath(n), 'utf8')) as Golden
  const find = (f: string) =>
    [
      resolve(root, '../samples', f),
      resolve(root, '../samples/SWIGVA01-MGT-02_02_20_2026', f),
      resolve(root, 'golden', f),
    ].find((p) => existsSync(p)) ?? resolve(root, '../samples', f)
  return { golden: g, inputs: g.inputs.map(find) }
}
const available = (n: string) =>
  existsSync(goldenPath(n)) && loadCase(n).inputs.every((p) => existsSync(p))

// Temporary until Task 6 provides ingest().
const ingestRows = (rows: VmRow[]): VmRow[] =>
  rows.filter((r) => !r.isTemplate).map((r, i) => ({ ...r, rowIndex: i }))

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12)

const check = (n: string, parse: (p: string) => VmRow[]) => {
  const { golden, inputs } = loadCase(n)
  const rows = ingestRows(parse(inputs[0] as string))
  expect(rows.length).toBe(golden.vms.length)
  for (const g of golden.vms) {
    const r = rows[g.i] as VmRow
    expect(sha(r.vmName), `h@${g.i}`).toBe(g.h)
    expect(Math.abs(r.provisionedMib - g.prov), `prov@${g.i}`).toBeLessThan(1e-6)
    expect(Math.abs(r.inUseMib - g.inuse), `inuse@${g.i}`).toBeLessThan(1e-6)
  }
}
const xlsx = (p: string) => parseXlsx(readFileSync(p))

describe('parity with Python oracle', () => {
  it.skipIf(!available('rvtools'))('rvtools', () => check('rvtools', (p) => parseRvtools(xlsx(p))))
  it.skipIf(!available('liveoptics'))('liveoptics', () =>
    check('liveoptics', (p) => parseLiveopticsXlsx(xlsx(p))),
  )
  it.skipIf(!available('swigva'))('swigva', () =>
    check('swigva', (p) => parseLiveopticsXlsx(xlsx(p))),
  )
  it.skipIf(!available('liveoptics_csv'))('liveoptics_csv', () =>
    check('liveoptics_csv', (p) => parseLiveopticsCsv(readFileSync(p, 'utf8'))),
  )
})
