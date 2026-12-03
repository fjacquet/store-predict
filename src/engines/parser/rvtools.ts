import type { SourceFormat, VmRow } from '@/types'
import {
  type Aliases,
  REQUIRED_RVTOOLS_COLUMNS,
  REQUIRED_RVTOOLS_VDISK_COLUMNS,
  REQUIRED_RVTOOLS_VPARTITION_COLUMNS,
  RVTOOLS_ALIASES,
  RVTOOLS_VDISK_ALIASES,
  RVTOOLS_VPARTITION_ALIASES,
  resolveColumns,
} from './columns'
import { IngestionError } from './errors'
import type { ParsedSheet, ParsedWorkbook } from './parseXlsx'

type Row = Record<string, unknown>
type Agg = { byUuid: Map<string, Map<string, number>>; byName: Map<string, Map<string, number>> }

const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i
// Decimal-only (Number() would accept 0x10, Infinity); non-finite or negative -> 0.
export const num = (v: unknown): number => {
  const n =
    typeof v === 'number' ? v : typeof v === 'string' && DECIMAL.test(v.trim()) ? Number(v) : 0
  return Number.isFinite(n) && n > 0 ? n : 0
}
export const text = (v: unknown): string => (v == null ? '' : String(v))
export const key = (v: unknown): string => text(v).trim()

// Real RVTools writes boolean cells. Text cells: only "true" counts (pandas astype(bool)
// would treat any non-empty string as true; kept stricter on purpose).
export const toBool = (v: unknown): boolean => {
  if (typeof v === 'boolean') return v
  if (typeof v === 'number') return v !== 0
  if (typeof v === 'string') return v.trim().toLowerCase() === 'true'
  return false
}

function sumPerVm(
  sheet: ParsedSheet | undefined,
  aliases: Aliases,
  required: string[],
  cols: string[],
  dedupCols: string[] = [],
): Agg | null {
  if (!sheet) return null
  let map: Record<string, string | null>
  try {
    map = resolveColumns(sheet.headers, aliases, required)
  } catch {
    return null
  }
  const byUuid = new Map<string, Map<string, number>>()
  const byName = new Map<string, Map<string, number>>()
  // A guest reports one filesystem once per mount point (bind mounts, container overlays,
  // kubelet volume mounts): keep one row per VM and identical dedupCols values.
  const seen = new Set<string>()
  const rows = dedupCols.length
    ? sheet.rows.filter((r) => {
        const vm = map.vm_uuid ? key(r[map.vm_uuid]) : ''
        const k = JSON.stringify([
          vm || (map.vm_name ? key(r[map.vm_name]) : ''),
          ...dedupCols.map((c) => (map[c] ? key(r[map[c] as string]) : '')),
        ])
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
    : sheet.rows
  for (const c of cols) {
    const u = new Map<string, number>()
    const n = new Map<string, number>()
    for (const r of rows) {
      const val = map[c] ? num(r[map[c] as string]) : 0
      const ku = map.vm_uuid ? key(r[map.vm_uuid]) : ''
      const kn = map.vm_name ? key(r[map.vm_name]) : ''
      u.set(ku, (u.get(ku) ?? 0) + val)
      n.set(kn, (n.get(kn) ?? 0) + val)
    }
    byUuid.set(c, u)
    byName.set(c, n)
  }
  return { byUuid, byName }
}

function lookup(agg: Agg | null, col: string, uuid: string, name: string): [number, boolean] {
  if (!agg) return [0, false]
  const u = agg.byUuid.get(col)
  if (uuid && u?.has(uuid)) return [u.get(uuid) as number, true]
  const n = agg.byName.get(col)
  if (name && n?.has(name)) return [n.get(name) as number, true]
  return [0, false]
}

export const parseRvtools = (wb: ParsedWorkbook): VmRow[] => parseRvtoolsKeyed(wb).map((k) => k.row)

export function parseRvtoolsKeyed(wb: ParsedWorkbook): { row: VmRow; uuid: string }[] {
  const vinfo = wb.sheets.get('vInfo')
  if (!vinfo) {
    throw new IngestionError('rvtools_no_vinfo')
  }
  const cm = resolveColumns(vinfo.headers, RVTOOLS_ALIASES, REQUIRED_RVTOOLS_COLUMNS)
  const get = (r: Row, c: string): unknown => (cm[c] ? r[cm[c] as string] : undefined)

  const vpart = sumPerVm(
    wb.sheets.get('vPartition'),
    RVTOOLS_VPARTITION_ALIASES,
    REQUIRED_RVTOOLS_VPARTITION_COLUMNS,
    ['capacity_mib', 'consumed_mib'],
    ['disk_key', 'capacity_mib', 'consumed_mib'],
  )
  const vdisk = sumPerVm(
    wb.sheets.get('vDisk'),
    RVTOOLS_VDISK_ALIASES,
    REQUIRED_RVTOOLS_VDISK_COLUMNS,
    ['capacity_mib'],
  )

  return vinfo.rows.map((r) => {
    const vmName = text(get(r, 'vm_name'))
    const uuid = key(get(r, 'vm_uuid'))
    const name = vmName.trim()

    const [guestCap, hasPart] = lookup(vpart, 'capacity_mib', uuid, name)
    const [guestUsed] = lookup(vpart, 'consumed_mib', uuid, name)
    let vmdk = num(get(r, 'total_disk_capacity_mib'))
    if (vmdk <= 0) vmdk = lookup(vdisk, 'capacity_mib', uuid, name)[0]

    const candidate = Math.max(guestCap, vmdk)
    const prov = candidate > 0 ? candidate : num(get(r, 'provisioned_mib'))
    const inUse = Math.min(hasPart ? guestUsed : num(get(r, 'in_use_mib')), prov)

    const row: VmRow = {
      rowIndex: 0,
      vmName,
      osName: text(get(r, 'os_name')),
      numCpus: Math.trunc(num(get(r, 'num_cpus'))),
      memoryMib: num(get(r, 'memory_mib')),
      provisionedMib: prov,
      inUseMib: inUse,
      datacenter: text(get(r, 'datacenter')),
      cluster: text(get(r, 'cluster')),
      isTemplate: toBool(get(r, 'is_template')),
      isPoweredOn: cm.powerstate ? text(get(r, 'powerstate')).toLowerCase() === 'poweredon' : true,
      sourceFormat: 'rvtools' as SourceFormat,
      vmDescription: text(get(r, 'vm_description')),
      vmFolder: text(get(r, 'vm_folder')),
      hwVersion: Math.trunc(num(get(r, 'hw_version'))),
      toolsStatus: text(get(r, 'tools_status')),
      peakIops: null,
      avgIops: null,
      peakThroughputMbs: null,
      avgThroughputMbs: null,
      peakLatencyMs: null,
      avgReadLatencyMs: null,
      avgWriteLatencyMs: null,
      iops8kEquivalent: null,
    }
    return { row, uuid }
  })
}
