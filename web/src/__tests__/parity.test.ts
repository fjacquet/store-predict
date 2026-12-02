// @vitest-environment node
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import rulesJson from '@/data/rules.json'
import { classifyAll } from '@/engines/classify/classify'
import { loadRules } from '@/engines/classify/rules'
import { runHealthChecks } from '@/engines/health/healthChecks'
import { parseIopsCsv } from '@/engines/layout/iops'
import { generateAllProposals } from '@/engines/layout/layout'
import { recommendStrategy } from '@/engines/layout/recommend'
import { ingest } from '@/engines/parser/ingest'
import { calculate } from '@/engines/sizing/calculate'
import { parseDrrCsv } from '@/engines/sizing/drrTable'
import { defaultSettings } from '@/engines/sizing/effectiveDrr'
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
  drr: number
  req: number
}
interface GoldenSummary {
  total_vms: number
  total_provisioned_mib: number
  total_in_use_mib: number
  total_required_mib: number
  weighted_avg_drr: number
  groups: Array<[string, number, number, number, number]>
}
const PROV: Record<string, string> = {
  rule_match: 'rule',
  os_fallback: 'os_fallback',
  default: 'unclassified',
}
const rules = loadRules(rulesJson)
const table = parseDrrCsv(readFileSync(resolve(__dirname, '../data/DRR.csv'), 'utf8'))
interface Golden {
  inputs: string[]
  vms: GoldenVm[]
  summary: GoldenSummary
  health: {
    total_vms_checked: number
    findings: Array<{
      check_id: string
      severity: string
      affected_count: number
      cluster_h: string
    }>
  }
  layout: Array<{
    strategy: string
    ds_count: number
    vm_counts: number[]
    used_mib: number[]
    metrics: Record<string, number | string>
  }>
  recommended: string
}
const METRIC_MAP: Record<string, string> = {
  total_ds_count: 'totalDsCount',
  total_raw_capacity_mib: 'totalRawCapacityMib',
  total_usable_capacity_mib: 'totalUsableCapacityMib',
  total_used_capacity_mib: 'totalUsedCapacityMib',
  avg_utilization_pct: 'avgUtilizationPct',
  min_utilization_pct: 'minUtilizationPct',
  max_utilization_pct: 'maxUtilizationPct',
  avg_vm_density: 'avgVmDensity',
  max_vm_density: 'maxVmDensity',
  total_iops_placed: 'totalIopsPlaced',
  max_iops_single_ds: 'maxIopsSingleDs',
  iops_headroom_pct: 'iopsHeadroomPct',
  isolation_score: 'isolationScore',
  snapshot_granularity_rating: 'snapshotGranularityRating',
  oversized_vm_count: 'oversizedVmCount',
}

const root = resolve(__dirname, '../..')
const goldenPath = (n: string) => resolve(root, 'golden', `${n}.json`)
const loadCase = (n: string) => {
  const g = JSON.parse(readFileSync(goldenPath(n), 'utf8')) as Golden
  const find = (f: string) => resolve(root, '../samples', f)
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
    const v = verdicts.get((rows[g.i] as VmRow).rowIndex)
    expect(v?.ruleName, `rule@${g.i}`).toBe(g.rule)
    expect(v?.category, `cat@${g.i}`).toBe(g.cat)
    expect(v?.subcategory, `sub@${g.i}`).toBe(g.sub)
    expect(v?.provenance, `conf@${g.i}`).toBe(PROV[g.conf])
  }
  const sum = calculate(rows, verdicts, new Map(), defaultSettings(table), table)
  for (const g of golden.vms) {
    const z = sum.vms[g.i]
    expect(Math.abs((z?.drr ?? Number.NaN) - g.drr), `drr@${g.i}`).toBeLessThan(1e-9)
    expect(Math.abs((z?.requiredMib ?? Number.NaN) - g.req), `req@${g.i}`).toBeLessThan(1e-9)
  }
  const gs = golden.summary
  const near = (a: number, b: number, m: string) => expect(Math.abs(a - b), m).toBeLessThan(1e-6)
  expect(sum.totalVms).toBe(gs.total_vms)
  near(sum.totalProvisionedMib, gs.total_provisioned_mib, 'tprov')
  near(sum.totalInUseMib, gs.total_in_use_mib, 'tinuse')
  near(sum.totalRequiredMib, gs.total_required_mib, 'treq')
  near(sum.weightedAvgDrr, gs.weighted_avg_drr, 'wavg')
  expect(sum.groups.length).toBe(gs.groups.length)
  gs.groups.forEach(([cat, drr, n, prov, req], i) => {
    const x = sum.groups[i]
    expect(x?.category, `gcat${i}`).toBe(cat)
    near(x?.drr ?? Number.NaN, drr, `gdrr${i}`)
    expect(x?.vmCount).toBe(n)
    near(x?.provisionedMib ?? Number.NaN, prov, `gprov${i}`)
    near(x?.requiredMib ?? Number.NaN, req, `greq${i}`)
  })
  expect(golden.health, 'golden missing health').toBeDefined()
  {
    const cats = new Map(golden.vms.map((g) => [g.i, g.cat]))
    const h = runHealthChecks(
      rows,
      (ri) => cats.get(ri) ?? '',
      (ri) => rows[ri]?.peakIops ?? 0,
    )
    expect(h.totalVmsChecked, 'health total').toBe(golden.health.total_vms_checked)
    expect(h.findings.length, 'health n').toBe(golden.health.findings.length)
    golden.health.findings.forEach((g, i) => {
      const f = h.findings[i]
      expect(f?.checkId, `hid${i}`).toBe(g.check_id)
      expect(f?.severity, `hsev${i}`).toBe(g.severity)
      expect(f?.affectedCount, `hcnt${i}`).toBe(g.affected_count)
      expect(f?.cluster ? sha(f.cluster) : '', `hcl${i}`).toBe(g.cluster_h)
    })
  }
  expect(golden.layout, 'golden missing layout').toBeDefined()
  {
    const iops = parseIopsCsv(readFileSync(resolve(__dirname, '../data/IOPS.csv'), 'utf8'))
    const props = generateAllProposals(sum, iops)
    expect(props.length, 'layout n').toBe(golden.layout.length)
    golden.layout.forEach((g, i) => {
      const p = props[i]
      const at = `${g.strategy}`
      expect(p?.strategy, `lstrat${i}`).toBe(g.strategy)
      expect(p?.datastores.length, `lds ${at}`).toBe(g.ds_count)
      expect(
        p?.datastores.map((d) => d.vmCount),
        `lvm ${at}`,
      ).toEqual(g.vm_counts)
      for (const [k, u] of g.used_mib.entries())
        near(p?.datastores[k]?.usedCapacityMib ?? Number.NaN, u, `lused ${at}[${k}]`)
      const m = (p?.metrics ?? {}) as unknown as Record<string, number | string>
      for (const [py, v] of Object.entries(g.metrics)) {
        const got = m[METRIC_MAP[py] as string]
        if (typeof v === 'string') expect(got, `lm ${at}.${py}`).toBe(v)
        else near(got as number, v, `lm ${at}.${py}`)
      }
    })
    expect(recommendStrategy(props), 'recommended').toBe(golden.recommended)
  }
}

describe('parity with Python oracle', () => {
  for (const n of [
    'rvtools',
    'liveoptics',
    'liveoptics_dir',
    'liveoptics_csv',
    'liveoptics_zip',
    'merged',
  ])
    it.skipIf(!available(n))(n, () => check(n))
})
