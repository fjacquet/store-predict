import type { VmRow } from '@/types'
import type { Verdict } from '../classify/classify'
import type { DrrTable } from './drrTable'
import { effectiveDrr, type SizingSettings, type VmOverride } from './effectiveDrr'
import { displayCategory, displaySubcategory } from './review'

export interface SizedVm {
  vm: VmRow
  category: string
  subcategory: string
  drr: number
  requiredMib: number
}
export interface WorkloadGroup {
  category: string
  drr: number
  vmCount: number
  provisionedMib: number
  inUseMib: number
  requiredMib: number
}
export interface SizingSummary {
  vms: SizedVm[]
  groups: WorkloadGroup[]
  totalVms: number
  totalProvisionedMib: number
  totalInUseMib: number
  totalRequiredMib: number
  weightedAvgDrr: number
}

export function calculate(
  vms: VmRow[],
  verdicts: ReadonlyMap<number, Verdict>,
  overrides: ReadonlyMap<number, VmOverride>,
  settings: SizingSettings,
  table: DrrTable,
): SizingSummary {
  const sized: SizedVm[] = []
  const groups = new Map<string, WorkloadGroup>()
  for (const vm of vms) {
    const o = overrides.get(vm.rowIndex)
    const v = verdicts.get(vm.rowIndex)
    if (!v) throw new Error(`calculate: no verdict for VM row ${vm.rowIndex}`)
    if (o?.ignored) continue
    const drr = effectiveDrr(v, o, settings, table)
    const category = displayCategory(v, o, table)
    const subcategory = displaySubcategory(v, o, table)
    const requiredMib = vm.provisionedMib / drr
    sized.push({ vm, category, subcategory, drr, requiredMib })
    const k = `${category}\u0000${drr}`
    const g = groups.get(k) ?? {
      category,
      drr,
      vmCount: 0,
      provisionedMib: 0,
      inUseMib: 0,
      requiredMib: 0,
    }
    g.vmCount++
    g.provisionedMib += vm.provisionedMib
    g.inUseMib += vm.inUseMib
    g.requiredMib += requiredMib
    groups.set(k, g)
  }
  // Python sorted(): code-point string order (not localeCompare), then numeric.
  const sorted = [...groups.values()].sort((a, b) =>
    a.category === b.category ? a.drr - b.drr : a.category < b.category ? -1 : 1,
  )
  const sum = (f: (s: SizedVm) => number) => sized.reduce((t, s) => t + f(s), 0)
  const totalProvisionedMib = sum((s) => s.vm.provisionedMib)
  const totalRequiredMib = sum((s) => s.requiredMib)
  return {
    vms: sized,
    groups: sorted,
    totalVms: sized.length,
    totalProvisionedMib,
    totalInUseMib: sum((s) => s.vm.inUseMib),
    totalRequiredMib,
    weightedAvgDrr: totalRequiredMib > 0 ? totalProvisionedMib / totalRequiredMib : 0,
  }
}
