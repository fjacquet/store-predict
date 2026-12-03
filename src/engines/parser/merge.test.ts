import { describe, expect, it } from 'vitest'
import type { VmRow } from '@/types'
import { mergeDualSources } from './merge'

const row = (o: Partial<VmRow>): VmRow => ({
  rowIndex: 0,
  vmName: 'x',
  osName: '',
  numCpus: 1,
  memoryMib: 1,
  provisionedMib: 100,
  inUseMib: 10,
  datacenter: '',
  cluster: '',
  isTemplate: false,
  isPoweredOn: true,
  sourceFormat: 'rvtools',
  vmDescription: '',
  vmFolder: '',
  hwVersion: 0,
  toolsStatus: '',
  peakIops: null,
  avgIops: null,
  peakThroughputMbs: null,
  avgThroughputMbs: null,
  peakLatencyMs: null,
  avgReadLatencyMs: null,
  avgWriteLatencyMs: null,
  iops8kEquivalent: null,
  ...o,
})

describe('mergeDualSources', () => {
  it('join_is_case_insensitive_and_trimmed', () => {
    const m = mergeDualSources(
      [row({ vmName: ' SQL01', osName: 'rv' })],
      [row({ vmName: 'sql01', osName: 'lo' })],
    )
    expect(m).toHaveLength(1)
    expect(m[0]?.vmName).toBe('SQL01')
    expect(m[0]?.osName).toBe('rv')
    expect(m[0]?.sourceFormat).toBe('merged')
  })

  it('unmatched_rows_kept_from_both_sides', () => {
    const m = mergeDualSources(
      [row({ vmName: 'rvonly', provisionedMib: 5, hwVersion: 13, toolsStatus: 'ok' })],
      [row({ vmName: 'loonly', provisionedMib: 7, inUseMib: 0, peakIops: 9 })],
    )
    expect(m.map((r) => r.vmName)).toEqual(['loonly', 'rvonly'])
    expect(m[0]).toMatchObject({ provisionedMib: 7, hwVersion: 0, toolsStatus: '', peakIops: 9 })
    expect(m[1]).toMatchObject({ provisionedMib: 5, hwVersion: 13, peakIops: null })
    expect(m.map((r) => r.rowIndex)).toEqual([0, 1])
  })

  it('liveoptics_only_zero_in_use_is_zero', () => {
    // Python gives NaN here; calculate() coerces NaN to 0.0.
    const m = mergeDualSources([], [row({ vmName: 'lo', inUseMib: 0 })])
    expect(m[0]?.inUseMib).toBe(0)
  })

  it('performance_taken_from_liveoptics', () => {
    const m = mergeDualSources(
      [row({ vmName: 'a', provisionedMib: 100, inUseMib: 10 })],
      [row({ vmName: 'A', provisionedMib: 999, inUseMib: 7, peakIops: 5, avgReadLatencyMs: 2 })],
    )
    expect(m[0]).toMatchObject({
      provisionedMib: 100,
      inUseMib: 7,
      peakIops: 5,
      avgReadLatencyMs: 2,
    })
  })

  it('in_use_falls_back_to_rvtools_when_liveoptics_zero', () => {
    const m = mergeDualSources(
      [row({ vmName: 'a', inUseMib: 10 })],
      [row({ vmName: 'a', inUseMib: 0 })],
    )
    expect(m[0]?.inUseMib).toBe(10)
  })

  it('duplicate_name_in_rvtools_follows_python_order', () => {
    // Same ordering as the Python port (keys sorted: alpha, dup, dup, zed), but only the first dup RVTools
    // row is joined with the LO row; the second is RVTools-only (see liveoptics_row_enriches_only_first...).
    const m = mergeDualSources(
      [
        row({ vmName: 'zed', provisionedMib: 5 }),
        row({ vmName: 'dup', provisionedMib: 10 }),
        row({ vmName: 'dup', provisionedMib: 20 }),
      ],
      [
        row({ vmName: 'DUP', inUseMib: 7, peakIops: 5 }),
        row({ vmName: 'alpha', provisionedMib: 3, inUseMib: 3, peakIops: 5 }),
      ],
    )
    expect(m.map((r) => [r.vmName, r.provisionedMib, r.inUseMib, r.peakIops])).toEqual([
      ['alpha', 3, 3, 5],
      ['dup', 10, 7, 5],
      ['dup', 20, 10, null],
      ['zed', 5, 10, null],
    ])
  })

  it('liveoptics_row_enriches_only_first_same_name_rvtools_row', () => {
    const m = mergeDualSources(
      [row({ vmName: 'web01', inUseMib: 10 }), row({ vmName: 'web01', inUseMib: 20 })],
      [row({ vmName: 'web01', inUseMib: 99, peakIops: 500 })],
    )
    expect(m[0]?.peakIops).toBe(500)
    expect(m[0]?.inUseMib).toBe(99)
    expect(m[1]?.peakIops).toBeNull()
    expect(m[1]?.inUseMib).toBe(20)
    expect(m.reduce((a, r) => a + (r.peakIops ?? 0), 0)).toBe(500)
  })
})
