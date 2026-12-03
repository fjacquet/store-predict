import type { Verdict } from '../classify/classify'
import { UNCLASSIFIED } from '../classify/classify'
import type { DrrTable, Workload } from './drrTable'

export type StorageModel = 'powerstore' | 'powerflex' | 'powervault'
export interface SizingSettings {
  storageModel: StorageModel
  unclassifiedDrr: number
}
export interface VmOverride {
  workloads?: Workload[]
  drr?: number
  ignored?: boolean
  confirmed?: boolean
}

export function defaultSettings(table: DrrTable): SizingSettings {
  return { storageModel: 'powerstore', unclassifiedDrr: table.ratio(UNCLASSIFIED) }
}

/** The picker offers DRR.csv's Unknown row; picking it must still follow the configured Unclassified DRR. */
export const isUnknownWorkload = (w: Workload): boolean =>
  w.category === UNCLASSIFIED.category && w.subcategory === UNCLASSIFIED.subcategory

function resolve(
  verdict: Verdict,
  o: VmOverride | undefined,
  s: SizingSettings,
  table: DrrTable,
): number {
  if (o?.drr !== undefined && Number.isFinite(o.drr) && o.drr > 0) return o.drr
  if (s.storageModel === 'powervault') return 1
  if (s.storageModel === 'powerflex') return 2
  if (o?.workloads?.length)
    return Math.min(
      ...o.workloads.map((w) => (isUnknownWorkload(w) ? s.unclassifiedDrr : table.ratio(w))),
    )
  if (verdict.provenance === 'unclassified') return s.unclassifiedDrr
  return table.ratio(verdict)
}

export function effectiveDrr(
  verdict: Verdict,
  override: VmOverride | undefined,
  settings: SizingSettings,
  table: DrrTable,
): number {
  const d = resolve(verdict, override, settings, table)
  return d > 0 ? d : 5
}
