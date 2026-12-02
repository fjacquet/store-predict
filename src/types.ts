export type SourceFormat = 'rvtools' | 'liveoptics_xlsx' | 'liveoptics_csv' | 'merged'

export interface VmRow {
  rowIndex: number
  vmName: string
  osName: string
  numCpus: number
  memoryMib: number
  provisionedMib: number
  inUseMib: number
  datacenter: string
  cluster: string
  isTemplate: boolean
  isPoweredOn: boolean
  sourceFormat: SourceFormat
  vmDescription: string
  vmFolder: string
  hwVersion: number
  toolsStatus: string
  peakIops: number | null
  avgIops: number | null
  peakThroughputMbs: number | null
  avgThroughputMbs: number | null
  peakLatencyMs: number | null
  avgReadLatencyMs: number | null
  avgWriteLatencyMs: number | null
  iops8kEquivalent: number | null
}
