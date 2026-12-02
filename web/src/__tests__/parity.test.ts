// @vitest-environment node
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import rulesJson from '@/data/rules.json'
import { classifyAll } from '@/engines/classify/classify'
import { loadRules } from '@/engines/classify/rules'
import { ingest } from '@/engines/parser/ingest'
import type { VmRow } from '@/types'

interface GoldenVm {
  i: number
  h: string
  prov: number
  inuse: number
  cat: string
  sub: string
  rule: string
  conf: string
}
const PROV: Record<string, string> = {
  rule_match: 'rule',
  os_fallback: 'os_fallback',
  default: 'unclassified',
}
const rules = loadRules(rulesJson)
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

const sha = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12)

const check = (n: string) => {
  const { golden, inputs } = loadCase(n)
  const rows = ingest(inputs.map((p) => ({ name: basename(p), bytes: readFileSync(p) })))
  expect(rows.length).toBe(golden.vms.length)
  const verdicts = classifyAll(rules, rows)
  for (const g of golden.vms) {
    const r = rows[g.i] as VmRow
    expect(sha(r.vmName), `h@${g.i}`).toBe(g.h)
    expect(Math.abs(r.provisionedMib - g.prov), `prov@${g.i}`).toBeLessThan(1e-6)
    expect(Math.abs(r.inUseMib - g.inuse), `inuse@${g.i}`).toBeLessThan(1e-6)
    const v = verdicts[g.i]
    expect(v?.ruleName, `rule@${g.i}`).toBe(g.rule)
    expect(v?.category, `cat@${g.i}`).toBe(g.cat)
    expect(v?.subcategory, `sub@${g.i}`).toBe(g.sub)
    expect(v?.provenance, `conf@${g.i}`).toBe(PROV[g.conf])
  }
}

describe('parity with Python oracle', () => {
  for (const n of ['rvtools', 'liveoptics', 'swigva', 'liveoptics_csv', 'ciges_zip', 'merged'])
    it.skipIf(!available(n))(n, () => check(n))
})
