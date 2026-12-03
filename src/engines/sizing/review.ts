import type { Verdict } from '../classify/classify'
import type { SizingSummary } from './calculate'
import type { DrrTable } from './drrTable'
import { isUnknownWorkload, type VmOverride } from './effectiveDrr'

// P2-3: the lowest-DRR override workload (ties: first), else the verdict's.
function displayWorkload(verdict: Verdict, override: VmOverride | undefined, table: DrrTable) {
  const ws = override?.workloads
  if (!ws?.length) return verdict
  let best = ws[0] as (typeof ws)[number]
  for (const w of ws) if (table.ratio(w) < table.ratio(best)) best = w
  return best
}

export const displayCategory = (v: Verdict, o: VmOverride | undefined, t: DrrTable): string =>
  displayWorkload(v, o, t).category

export const displaySubcategory = (v: Verdict, o: VmOverride | undefined, t: DrrTable): string =>
  displayWorkload(v, o, t).subcategory

// Reviewed semantics (P2-R7): ignoring IS a review decision, but ignored VMs are out of scope for
// every KPI (absent from the summary: neither numerator nor denominator). Confirming an
// unclassified VM keeps it Unclassified: confirmation is not classification.
export function isReviewed(o: VmOverride | undefined): boolean {
  return !!(o?.confirmed || o?.workloads?.length || o?.drr !== undefined || o?.ignored)
}

export interface ReviewKpis {
  provisionedMib: number
  requiredMib: number
  effectiveDrr: number
  unclassifiedMib: number
  unclassifiedRequiredMib: number
  reviewedMib: number
  reviewedPct: number
  vmCount: number
}

export function reviewKpis(
  summary: SizingSummary,
  verdicts: ReadonlyMap<number, Verdict>,
  overrides: ReadonlyMap<number, VmOverride>,
): ReviewKpis {
  let unclassifiedMib = 0
  let unclassifiedRequiredMib = 0
  let reviewedMib = 0
  for (const s of summary.vms) {
    const o = overrides.get(s.vm.rowIndex)
    if (isReviewed(o)) reviewedMib += s.vm.provisionedMib
    if (
      verdicts.get(s.vm.rowIndex)?.provenance === 'unclassified' &&
      (o?.workloads ?? []).every(isUnknownWorkload)
    ) {
      unclassifiedMib += s.vm.provisionedMib
      unclassifiedRequiredMib += s.requiredMib
    }
  }
  const total = summary.totalProvisionedMib
  return {
    provisionedMib: total,
    requiredMib: summary.totalRequiredMib,
    effectiveDrr: summary.weightedAvgDrr,
    unclassifiedMib,
    unclassifiedRequiredMib,
    reviewedMib,
    reviewedPct: total > 0 ? (reviewedMib / total) * 100 : 0,
    vmCount: summary.totalVms,
  }
}
