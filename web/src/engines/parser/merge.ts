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
 * Row order = join keys sorted ascending; duplicates form a cartesian product (RVTools outer, LiveOptics inner).
 * Like Python, vm_folder and peak_latency_ms are not carried through the merge.
 */
export function mergeDualSources(rv: VmRow[], lo: VmRow[]): VmRow[] {
  const rg = group(rv)
  const lg = group(lo)
  const keys = [...new Set([...rg.keys(), ...lg.keys()])].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  )
  const out: VmRow[] = []
  for (const k of keys) {
    for (const r of rg.get(k) ?? [undefined]) {
      for (const l of lg.get(k) ?? [undefined]) {
        const base = (r ?? l) as VmRow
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
