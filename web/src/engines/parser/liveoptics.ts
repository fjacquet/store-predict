import * as XLSX from 'xlsx'
import type { VmRow } from '@/types'
import {
  LIVEOPTICS_ALIASES,
  LIVEOPTICS_PERFORMANCE_ALIASES,
  LIVEOPTICS_VM_DISKS_ALIASES,
  REQUIRED_LIVEOPTICS_COLUMNS,
  REQUIRED_LIVEOPTICS_PERFORMANCE_COLUMNS,
  REQUIRED_LIVEOPTICS_VM_DISKS_COLUMNS,
  resolveColumns,
} from './columns'
import { IngestionError } from './errors'
import { type ParsedSheet, type ParsedWorkbook, sheetToParsed } from './parseXlsx'
import { num, text, toBool } from './rvtools'

type Row = Record<string, unknown>
type Perf = Pick<
  VmRow,
  | 'peakIops'
  | 'avgIops'
  | 'peakThroughputMbs'
  | 'avgThroughputMbs'
  | 'peakLatencyMs'
  | 'avgReadLatencyMs'
  | 'avgWriteLatencyMs'
  | 'iops8kEquivalent'
>

const numOrNull = (v: unknown): number | null => {
  if (v == null || typeof v === 'boolean' || (typeof v === 'string' && v.trim() === '')) return null
  const n = Number(v)
  return Number.isNaN(n) ? null : n
}
// pandas astype(str) renders NaN as "nan"; the MOB ID join compares those strings.
const pstr = (v: unknown): string => (v == null ? 'nan' : String(v).trim())

/** Optional sheet: any problem (absent, missing columns) means "no data", never an error. */
function resolveOptional(
  sheet: ParsedSheet | undefined,
  aliases: Record<string, string[]>,
  required: string[],
): Record<string, string | null> | null {
  if (!sheet) return null
  try {
    return resolveColumns(sheet.headers, aliases, required)
  } catch {
    return null
  }
}

interface DiskAgg {
  mobId: string
  vmName: string
  prov: number
  used: number
}

function aggregateVmDisks(sheet: ParsedSheet | undefined): Map<string, DiskAgg> | null {
  const cm = resolveOptional(
    sheet,
    LIVEOPTICS_VM_DISKS_ALIASES,
    REQUIRED_LIVEOPTICS_VM_DISKS_COLUMNS,
  )
  if (!sheet || !cm) return null
  const mobCol = cm.mob_id
  const nameCol = cm.vm_name
  const byMob = mobCol != null && sheet.rows.every((r) => r[mobCol] != null)
  const keyCol = byMob ? mobCol : nameCol
  if (!keyCol) return null
  const out = new Map<string, DiskAgg>()
  for (const r of sheet.rows) {
    const k = pstr(r[keyCol])
    const g = out.get(k) ?? {
      mobId: mobCol ? pstr(r[mobCol]) : '',
      vmName: nameCol ? pstr(r[nameCol]) : '',
      prov: 0,
      used: 0,
    }
    g.prov += num(r[cm.capacity_mib as string])
    g.used += cm.used_mib ? num(r[cm.used_mib]) : 0
    out.set(k, g)
  }
  return out.size > 0 ? out : null
}

function perfByName(sheet: ParsedSheet | undefined): Map<string, Perf> | null {
  const cm = resolveOptional(
    sheet,
    LIVEOPTICS_PERFORMANCE_ALIASES,
    REQUIRED_LIVEOPTICS_PERFORMANCE_COLUMNS,
  )
  if (!sheet || !cm || sheet.rows.length === 0) return null
  const col = (r: Row, c: string) => numOrNull(cm[c] ? r[cm[c] as string] : null)
  const out = new Map<string, Perf>()
  for (const r of sheet.rows) {
    const peakKbs = col(r, 'peak_throughput_kbs')
    const avgKbs = col(r, 'avg_throughput_kbs')
    const p: Perf = {
      peakIops: col(r, 'peak_iops'),
      avgIops: col(r, 'avg_iops'),
      peakThroughputMbs: peakKbs == null ? null : peakKbs / 1024,
      avgThroughputMbs: avgKbs == null ? null : avgKbs / 1024,
      peakLatencyMs: col(r, 'peak_latency_ms'),
      avgReadLatencyMs: col(r, 'avg_read_latency_ms'),
      avgWriteLatencyMs: col(r, 'avg_write_latency_ms'),
      iops8kEquivalent: avgKbs == null ? null : avgKbs / 8,
    }
    // Duplicate names: first wins (pandas would duplicate the VM row; not meaningful).
    const k = text(r[cm.vm_name as string]).trim()
    if (!out.has(k)) out.set(k, p)
  }
  return out
}

const NO_PERF: Perf = {
  peakIops: null,
  avgIops: null,
  peakThroughputMbs: null,
  avgThroughputMbs: null,
  peakLatencyMs: null,
  avgReadLatencyMs: null,
  avgWriteLatencyMs: null,
  iops8kEquivalent: null,
}

function buildRows(
  vms: ParsedSheet,
  sourceFormat: VmRow['sourceFormat'],
  disks: Map<string, DiskAgg> | null,
  perf: Map<string, Perf> | null,
): VmRow[] {
  const cm = resolveColumns(vms.headers, LIVEOPTICS_ALIASES, REQUIRED_LIVEOPTICS_COLUMNS)
  const get = (r: Row, c: string): unknown => (cm[c] ? r[cm[c] as string] : undefined)
  const mobInVms = vms.headers.includes('MOB ID')
  // Mirrors Python: join by MOB ID when the VMs sheet has it and no disk row lacks one.
  const useMob = mobInVms && disks != null && [...disks.values()].every((d) => d.mobId !== '')
  const diskByKey = new Map<string, DiskAgg>()
  for (const d of disks?.values() ?? []) diskByKey.set(useMob ? d.mobId : d.vmName, d)

  return vms.rows.map((r): VmRow => {
    let vmName = text(get(r, 'vm_name'))
    let prov = num(get(r, 'provisioned_mib'))
    let inUse = num(get(r, 'in_use_mib'))
    const d = diskByKey.get(useMob ? pstr(r['MOB ID']) : vmName.trim())
    if (d) {
      prov = d.prov
      inUse = d.used
    }
    let p = NO_PERF
    if (perf) {
      vmName = vmName.trim()
      p = perf.get(vmName) ?? NO_PERF
    }
    return {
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
      sourceFormat,
      vmDescription: text(get(r, 'vm_description')),
      vmFolder: text(get(r, 'vm_folder')),
      hwVersion: 0,
      toolsStatus: '',
      ...p,
    }
  })
}

export function parseLiveopticsXlsx(wb: ParsedWorkbook): VmRow[] {
  const vms = wb.sheets.get('VMs')
  if (!vms) {
    throw new IngestionError(
      "Cannot read LiveOptics file. Expected an xlsx file with a 'VMs' sheet.",
    )
  }
  return buildRows(
    vms,
    'liveoptics_xlsx',
    aggregateVmDisks(wb.sheets.get('VM Disks')),
    perfByName(wb.sheets.get('VM Performance')),
  )
}

/** `csv` must already be decoded (UTF-8 / Latin-1 is the caller's job). */
export function parseLiveopticsCsv(csv: string): VmRow[] {
  // raw: true -> no per-cell type inference (leading zeros, date-like names stay text).
  const wb = XLSX.read(csv.replace(/^\uFEFF/, ''), { type: 'string', raw: true, dense: true })
  const name = wb.SheetNames[0]
  const ws = name ? wb.Sheets[name] : undefined
  if (!name || !ws) throw new IngestionError('Failed to read CSV file.')
  return buildRows(sheetToParsed('VMs', ws), 'liveoptics_csv', null, null)
}
