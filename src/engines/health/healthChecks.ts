import type { VmRow } from '@/types'
import { DEFAULT_CONSTRAINTS } from '../layout/models'

export type Severity = 'critical' | 'warning' | 'info'
export interface HealthFinding {
  checkId: string
  severity: Severity
  titleKey: string
  detailKey: string
  affectedCount: number
  /** max 5, display only: never log */
  affectedVms: string[]
  cluster: string
  remediationKey: string
}
export interface HealthResult {
  findings: HealthFinding[]
  totalVmsChecked: number
  hasData: boolean
  iopsBudget: number
}

const POWERED_OFF_RATIO = 0.3
const UNKNOWN_RATIO = 0.25
const LARGE_VM_MIB = 1024 * 1024
const OLD_HW = 17
const VERY_OLD_HW = 14
export const NO_CLUSTER = '(No Cluster)'

const num = (x: number | null | undefined) => (x == null || Number.isNaN(x) ? 0 : x)
// pandas groupby(sort=True) orders strings by code point
const cmp = (a: string, b: string) => {
  const x = Array.from(a)
  const y = Array.from(b)
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const d = (x[i] as string).codePointAt(0) ?? 0
    const e = (y[i] as string).codePointAt(0) ?? 0
    if (d !== e) return d - e
  }
  return x.length - y.length
}

function mk(
  checkId: string,
  severity: Severity,
  bad: VmRow[],
  cluster = '',
  count = bad.length,
): HealthFinding {
  const name = checkId.split('.')[1] as string
  return {
    checkId,
    severity,
    titleKey: `concerns:health.${name}.title`,
    detailKey: `concerns:health.${name}.detail`,
    affectedCount: count,
    affectedVms: bad.slice(0, 5).map((v) => v.vmName),
    cluster,
    remediationKey: `concerns:remediation.${name}`,
  }
}

function byCluster(active: VmRow[]): Array<[string, VmRow[]]> {
  const m = new Map<string, VmRow[]>()
  for (const v of active) {
    const k = v.cluster.trim() || NO_CLUSTER
    const a = m.get(k)
    if (a) a.push(v)
    else m.set(k, [v])
  }
  return [...m.entries()].sort((a, b) => cmp(a[0], b[0]))
}

export function runHealthChecks(
  vms: VmRow[],
  categoryOf: (rowIndex: number) => string,
  peakIopsOf: (rowIndex: number) => number = () => 0,
  iopsBudget: number = DEFAULT_CONSTRAINTS.iopsBudgetPerDs,
): HealthResult {
  if (vms.length === 0) return { findings: [], totalVmsChecked: 0, hasData: false, iopsBudget }
  const active = vms.filter((v) => v.isPoweredOn && !v.isTemplate)
  const out: HealthFinding[] = []
  const add = (id: string, sev: Severity, bad: VmRow[]) => {
    if (bad.length) out.push(mk(id, sev, bad))
  }

  add(
    'data_quality.missing_os',
    'warning',
    active.filter((v) => v.osName.trim() === ''),
  )
  add(
    'data_quality.zero_provisioned',
    'warning',
    active.filter((v) => num(v.provisionedMib) === 0),
  )
  add(
    'data_quality.missing_cpu',
    'info',
    active.filter((v) => num(v.numCpus) === 0),
  )
  add(
    'data_quality.missing_ram',
    'info',
    active.filter((v) => num(v.memoryMib) === 0),
  )

  const off = vms.filter((v) => !v.isPoweredOn).length
  if (off / vms.length > POWERED_OFF_RATIO)
    out.push(mk('data_quality.high_powered_off_ratio', 'info', [], '', off))

  const isUnknown = (v: VmRow) => categoryOf(v.rowIndex).startsWith('Unknown')
  const unknown = active.filter(isUnknown)
  if (active.length > 0 && unknown.length / active.length > UNKNOWN_RATIO)
    out.push(mk('sizing_risk.high_unknown_ratio', 'warning', unknown))
  add(
    'sizing_risk.large_unknown_vms',
    'warning',
    unknown.filter((v) => num(v.provisionedMib) >= LARGE_VM_MIB),
  )
  add(
    'sizing_risk.iops_budget_exceeded',
    'warning',
    active.filter((v) => num(v.peakIops ?? peakIopsOf(v.rowIndex)) > iopsBudget),
  )

  add(
    'best_practice.no_cluster',
    'warning',
    active.filter((v) => v.cluster.trim() === ''),
  )

  const hw = (v: VmRow) => Math.trunc(num(v.hwVersion))
  if (active.some((v) => hw(v) > 0)) {
    for (const [name, g] of byCluster(active)) {
      if (!g.some((v) => hw(v) > 0)) continue
      const veryOld = g.filter((v) => hw(v) > 0 && hw(v) < VERY_OLD_HW)
      if (veryOld.length) {
        out.push(mk('best_practice.very_old_hw_version', 'critical', veryOld, name))
        continue
      }
      const old = g.filter((v) => hw(v) >= VERY_OLD_HW && hw(v) < OLD_HW)
      if (old.length) out.push(mk('best_practice.old_hw_version', 'warning', old, name))
    }
  }

  for (const [name, g] of byCluster(active))
    if (name !== NO_CLUSTER && g.length < 3)
      out.push(mk('best_practice.small_cluster_ha', 'warning', g, name))

  if (active.some((v) => v.toolsStatus !== '')) {
    add(
      'best_practice.tools_not_installed',
      'critical',
      active.filter((v) => v.toolsStatus === 'toolsNotInstalled'),
    )
    add(
      'best_practice.tools_not_running',
      'warning',
      active.filter((v) => v.toolsStatus === 'toolsNotRunning'),
    )
  }

  return { findings: out, totalVmsChecked: active.length, hasData: true, iopsBudget }
}
