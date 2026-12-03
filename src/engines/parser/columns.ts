import { IngestionError } from './errors'

export type Aliases = Record<string, string[]>

export const REQUIRED_RVTOOLS_COLUMNS = ['vm_name', 'os_name', 'provisioned_mib', 'in_use_mib']
export const REQUIRED_RVTOOLS_VDISK_COLUMNS = ['capacity_mib']
export const REQUIRED_RVTOOLS_VPARTITION_COLUMNS = ['capacity_mib']
export const REQUIRED_RVTOOLS_VDATASTORE_COLUMNS = ['name', 'type']

export const RVTOOLS_ALIASES: Aliases = {
  vm_name: ['VM', 'VM Name'],
  powerstate: ['Powerstate', 'Power State'],
  is_template: ['Template'],
  os_name: ['OS according to the VMware Tools', 'OS according to the configuration file'],
  num_cpus: ['CPUs', 'Num CPUs', 'vCPUs'],
  memory_mib: ['Memory', 'Memory MB', 'Memory MiB'],
  provisioned_mib: ['Provisioned MB', 'Provisioned MiB'],
  in_use_mib: ['In Use MB', 'In Use MiB'],
  total_disk_capacity_mib: ['Total disk capacity MiB', 'Total disk capacity MB'],
  datacenter: ['Datacenter'],
  cluster: ['Cluster'],
  vm_description: ['Annotation', 'Notes'],
  vm_folder: ['Folder', 'VM Folder', 'Path'],
  hw_version: ['HW version', 'Hardware version', 'HW Version'],
  tools_status: ['Tools Status', 'VMware Tools Status'],
  vm_uuid: ['VM UUID'],
  vm_path: ['Path'],
}

export const LIVEOPTICS_ALIASES: Aliases = {
  vm_name: ['VM Name'],
  os_name: ['VM OS'],
  num_cpus: ['Virtual CPU', 'vCPU', 'CPUs'],
  memory_mib: ['Provisioned Memory (MiB)', 'Memory (MiB)', 'Memory MB'],
  provisioned_mib: ['Virtual Disk Size (MiB)'],
  in_use_mib: ['Guest VM Disk Used (MiB)'],
  is_template: ['Template'],
  powerstate: ['Power State'],
  datacenter: ['Datacenter'],
  cluster: ['Cluster'],
  vm_description: ['Description', 'Notes', 'Annotation'],
  vm_folder: ['Folder', 'Path', 'VM Folder'],
}

export const REQUIRED_LIVEOPTICS_COLUMNS = ['vm_name', 'os_name', 'provisioned_mib', 'in_use_mib']

export const LIVEOPTICS_PERFORMANCE_ALIASES: Aliases = {
  vm_name: ['VM Name'],
  peak_iops: ['Peak IOPS', 'Peak Total IOPS'],
  avg_iops: ['Average IOPS', 'Average Total IOPS'],
  peak_throughput_kbs: ['Max KB/sec', 'Peak KB/sec', 'Max Total KB/sec'],
  avg_throughput_kbs: ['Average KB/sec', 'Average Total KB/sec'],
  peak_latency_ms: ['Max Latency(ms)', 'Peak Latency(ms)', 'Max Latency (ms)'],
  avg_read_latency_ms: ['Average Read Latency(ms)', 'Average Read Latency (ms)'],
  avg_write_latency_ms: ['Average Write Latency(ms)', 'Average Write Latency (ms)'],
}
export const REQUIRED_LIVEOPTICS_PERFORMANCE_COLUMNS = ['vm_name', 'peak_iops']

export const LIVEOPTICS_VM_DISKS_ALIASES: Aliases = {
  mob_id: ['MOB ID'],
  vm_name: ['VM Name'],
  instance_uuid: ['InstanceUUID'],
  capacity_mib: ['Capacity (MiB)'],
  used_mib: ['Used (MiB)'],
}
export const REQUIRED_LIVEOPTICS_VM_DISKS_COLUMNS = ['capacity_mib']

export const RVTOOLS_VDISK_ALIASES: Aliases = {
  vm_uuid: ['VM UUID'],
  vm_name: ['VM'],
  capacity_mib: ['Capacity MiB', 'Capacity MB'],
}

export const RVTOOLS_VPARTITION_ALIASES: Aliases = {
  vm_uuid: ['VM UUID'],
  vm_name: ['VM'],
  disk_key: ['Disk Key'],
  capacity_mib: ['Capacity MiB', 'Capacity MB'],
  consumed_mib: ['Consumed MiB', 'Consumed MB'],
}

export const RVTOOLS_VDATASTORE_ALIASES: Aliases = {
  name: ['Name'],
  type: ['Type'],
}

export function resolveColumns(
  headers: string[],
  aliases: Aliases,
  required: string[],
): Record<string, string | null> {
  const trimmed = headers.map((h) => h.trim())
  const map: Record<string, string | null> = {}
  for (const [canonical, list] of Object.entries(aliases)) {
    map[canonical] = list.find((a) => trimmed.includes(a)) ?? null
  }
  const missing = required.filter((c) => map[c] == null).sort()
  if (missing.length > 0) {
    throw new IngestionError('missing_columns', {
      missing: missing.join(', '),
      available: trimmed.slice(0, 15).join(', '),
    })
  }
  return map
}
