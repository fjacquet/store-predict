import { useMemo } from 'react'
import { DRR_TABLE, IOPS_DEFAULTS, RULES } from '@/data/reference'
import { classifyAll } from '@/engines/classify/classify'
import { runHealthChecks } from '@/engines/health/healthChecks'
import { generateAllProposals } from '@/engines/layout/layout'
import { recommendStrategy } from '@/engines/layout/recommend'
import { calculate } from '@/engines/sizing/calculate'
import { reviewKpis } from '@/engines/sizing/review'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'

const NO_ROWS: VmRow[] = []
const uniq = (xs: string[]): string[] => [...new Set(xs)].sort()

// The only useMemos in src/: classification + sizing are derived from store inputs, never stored.
export function useSizingView() {
  const rows = useSessionStore((s) => s.rows) ?? NO_ROWS
  const overrides = useSessionStore((s) => s.overrides)
  const settings = useSessionStore((s) => s.settings)
  const scope = useSessionStore((s) => s.scope)
  const constraints = useSessionStore((s) => s.layoutConstraints)

  // Verdicts depend on rows only: an override/settings/scope change must not re-classify.
  const verdicts = useMemo(() => classifyAll(RULES, rows, []), [rows])
  return useMemo(() => {
    const inScope = rows
      .filter(
        (r) =>
          (!scope.datacenters.length || scope.datacenters.includes(r.datacenter)) &&
          (!scope.clusters.length || scope.clusters.includes(r.cluster)),
      )
      .sort((a, b) => b.provisionedMib - a.provisionedMib)
    const summary = calculate(inScope, verdicts, overrides, settings, DRR_TABLE)
    // Health sees what the sizing sees: in-scope, non-ignored VMs, display categories.
    const cat = new Map(summary.vms.map((s) => [s.vm.rowIndex, s.category]))
    const health = runHealthChecks(
      summary.vms.map((s) => s.vm),
      (i) => cat.get(i) ?? '',
    )
    const proposals = generateAllProposals(summary, IOPS_DEFAULTS, constraints)
    return {
      health,
      proposals,
      recommended: recommendStrategy(proposals),
      verdicts,
      inScope,
      summary,
      kpis: reviewKpis(summary, verdicts, overrides),
      datacenters: uniq(rows.map((r) => r.datacenter)),
      clusters: uniq(rows.map((r) => r.cluster)),
      maxProvisionedMib: inScope.reduce((m, r) => Math.max(m, r.provisionedMib), 0),
    }
  }, [rows, verdicts, overrides, settings, scope, constraints])
}

export type SizingView = ReturnType<typeof useSizingView>
