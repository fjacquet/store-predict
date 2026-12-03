import type { VmRow } from '@/types'

const group = (rows: VmRow[]): Map<string, VmRow[]> => {
  const m = new Map<string, VmRow[]>()
  for (const r of rows) {
    const k = r.vmName.trim().toLowerCase()
    m.set(k, [...(m.get(k) ?? []), r])
  }
  return m
}

/**
 * Port of merger.merge_dual_sources (pandas outer merge on trimmed lower-case name).
 * Row order = join keys sorted ascending; a LiveOptics row joins only the first same-name RVTools row (the rest stay RVTools-only), so same-name VMs
 * from several vCenters do not double-count IOPS or in-use.
 * Like Python, vm_folder and peak_latency_ms are not carried through the merge.
 */
export function mergeDualSources(rv: VmRow[], lo: VmRow[]): VmRow[] {
  const rg = group(rv)
  const lg = group(lo)
  // Default `<` compares UTF-16 code units; pandas sorts by code point. Differs only for astral-plane names.
  const keys = [...new Set([...rg.keys(), ...lg.keys()])].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  )
  const out: VmRow[] = []
  for (const k of keys) {
    const rvRows = rg.get(k) ?? [undefined]
    for (const [i, r] of rvRows.entries()) {
      for (const l of i === 0 ? (lg.get(k) ?? [undefined]) : [undefined]) {
        const base = (r ?? l) as VmRow
        // LO-only VM with in-use 0: Python yields NaN (falls back to the absent RVTools value) and every
        // Python consumer (_safe_float in calculation) coerces it to 0, so we emit 0 directly.
        const preferLo = l !== undefined && l.inUseMib > 0
        out.push({
          rowIndex: out.length,
          vmName: base.vmName.trim(),
          osName: base.osName,
          numCpus: base.numCpus,
          memoryMib: base.memoryMib,
          provisionedMib: base.provisionedMib,
          inUseMib: preferLo ? (l as VmRow).inUseMib : (r ?? (l as VmRow)).inUseMib,
          datacenter: base.datacenter,
          cluster: base.cluster,
          isTemplate: base.isTemplate,
          isPoweredOn: base.isPoweredOn,
          sourceFormat: 'merged',
          // Python has NaN for LO-only rows; downstream treats it as empty.
          vmDescription: r?.vmDescription ?? '',
          vmFolder: '',
          hwVersion: r?.hwVersion ?? 0,
          toolsStatus: r?.toolsStatus ?? '',
          peakIops: l?.peakIops ?? null,
          avgIops: l?.avgIops ?? null,
          peakThroughputMbs: l?.peakThroughputMbs ?? null,
          avgThroughputMbs: l?.avgThroughputMbs ?? null,
          peakLatencyMs: null,
          avgReadLatencyMs: l?.avgReadLatencyMs ?? null,
          avgWriteLatencyMs: l?.avgWriteLatencyMs ?? null,
          iops8kEquivalent: l?.iops8kEquivalent ?? null,
        })
      }
    }
  }
  return out
}
