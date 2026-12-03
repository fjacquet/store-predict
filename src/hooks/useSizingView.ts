import { useMemo } from 'react'
import { DRR_TABLE, IOPS_DEFAULTS, RULES } from '@/data/reference'
import { classifyAll } from '@/engines/classify/classify'
import { runHealthChecks } from '@/engines/health/healthChecks'
import { generateAllProposals, hasPerformanceData } from '@/engines/layout/layout'
import type { PlacementConstraints } from '@/engines/layout/models'
import { recommendStrategy } from '@/engines/layout/recommend'
import type { SizingSummary } from '@/engines/sizing/calculate'
import { calculate } from '@/engines/sizing/calculate'
import { reviewKpis } from '@/engines/sizing/review'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'

const NO_ROWS: VmRow[] = []
// Verdicts depend on rows only; keyed by identity so remounting a screen never re-classifies.
const VERDICTS = new WeakMap<VmRow[], ReturnType<typeof classifyAll>>()
const verdictsFor = (rows: VmRow[]) => {
  const hit = VERDICTS.get(rows)
  if (hit) return hit
  const v = classifyAll(RULES, rows, [])
  VERDICTS.set(rows, v)
  return v
}
const uniq = (xs: string[]): string[] => [...new Set(xs)].sort()

// The only useMemos in src/: classification + sizing are derived from store inputs, never stored.
export function useSizingView() {
  const rows = useSessionStore((s) => s.rows) ?? NO_ROWS
  const overrides = useSessionStore((s) => s.overrides)
  const settings = useSessionStore((s) => s.settings)
  const scope = useSessionStore((s) => s.scope)

  const verdicts = verdictsFor(rows)
  return useMemo(() => {
    const inScope = rows
      .filter(
        (r) =>
          (!scope.datacenters.length || scope.datacenters.includes(r.datacenter)) &&
          (!scope.clusters.length || scope.clusters.includes(r.cluster)),
      )
      .sort((a, b) => b.provisionedMib - a.provisionedMib)
    const summary = calculate(inScope, verdicts, overrides, settings, DRR_TABLE)
    return {
      verdicts,
      inScope,
      summary,
      kpis: reviewKpis(summary, verdicts, overrides),
      datacenters: uniq(rows.map((r) => r.datacenter)),
      clusters: uniq(rows.map((r) => r.cluster)),
      maxProvisionedMib: inScope.reduce((m, r) => Math.max(m, r.provisionedMib), 0),
    }
  }, [rows, verdicts, overrides, settings, scope])
}

// Health sees what the sizing sees: in-scope, non-ignored VMs, display categories.
export function useHealthView(summary: SizingSummary) {
  const iopsBudget = useSessionStore((s) => s.layoutConstraints.iopsBudgetPerDs)
  return useMemo(() => {
    const cat = new Map(summary.vms.map((s) => [s.vm.rowIndex, s.category]))
    return runHealthChecks(
      summary.vms.map((s) => s.vm),
      (i) => cat.get(i) ?? '',
      undefined,
      iopsBudget,
    )
  }, [summary, iopsBudget])
}

export function useLayoutView(summary: SizingSummary, constraints: PlacementConstraints) {
  return useMemo(() => {
    const proposals = generateAllProposals(summary, IOPS_DEFAULTS, constraints)
    return {
      proposals,
      recommended: recommendStrategy(proposals),
      hasPerformanceData: hasPerformanceData(summary),
    }
  }, [summary, constraints])
}

export type SizingView = ReturnType<typeof useSizingView>
