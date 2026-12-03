import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CONSTRAINTS } from '@/engines/layout/models'
import { serializeSession } from '@/engines/session/sessionFile'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { useIngest } from './useIngest'

const s = () => useSessionStore.getState()
const json = (text: string) => new File([text], 'session.json', { type: 'application/json' })

describe('useIngest session routing', () => {
  beforeEach(() => {
    act(() => {
      s().reset()
      s().loadRows([{ rowIndex: 0 } as VmRow], ['old.xlsx'])
      s().setOverride(0, { confirmed: true })
    })
  })

  it('invalid_session_shows_error_and_keeps_state', async () => {
    const { result } = renderHook(() => useIngest())
    await act(() => result.current.ingestFiles([json('{nope')]))
    expect(result.current.pending).toBe(true)
    await act(() => result.current.confirmReplace())
    expect(result.current.error).toBe('This file is not valid JSON.')
    expect(s().rows).toHaveLength(1)
    expect(s().sourceNames).toEqual(['old.xlsx'])
    expect(s().overrides.get(0)).toEqual({ confirmed: true })
  })

  it('six_files_rejected_before_worker', async () => {
    const files = [1, 2, 3, 4, 5, 6].map((i) => new File(['x'], `a${i}.xlsx`))
    const { result } = renderHook(() => useIngest())
    await act(() => result.current.ingestFiles(files))
    expect(result.current.error).toBe(
      'Upload at most five data files (up to four RVTools and one LiveOptics).',
    )
    expect(s().sourceNames).toEqual(['old.xlsx'])
  })

  it('json_with_other_files_is_rejected', async () => {
    const { result } = renderHook(() => useIngest())
    await act(() => result.current.ingestFiles([json('{}'), new File(['x'], 'a.csv')]))
    expect(result.current.error).toBe('Load a session file on its own, without other files.')
    expect(s().sourceNames).toEqual(['old.xlsx'])
  })

  it('valid_session_is_restored', async () => {
    const text = serializeSession(
      {
        projectName: 'P',
        sourceNames: ['n.xlsx'],
        rows: [],
        overrides: [],
        settings: { storageModel: 'powerflex', unclassifiedDrr: 2.5 },
        scope: { datacenters: [], clusters: [] },
        layoutConstraints: DEFAULT_CONSTRAINTS,
      },
      new Date(),
    )
    const full = JSON.parse(text)
    full.rows = [0, 1].map((i) => ({ ...validRow, rowIndex: i }))
    full.overrides = [[1, { ignored: true }]]
    const { result } = renderHook(() => useIngest())
    await act(() => result.current.ingestFiles([json(JSON.stringify(full))]))
    expect(s().rows).toHaveLength(1) // held back until the user confirms
    await act(() => result.current.confirmReplace())
    expect(result.current.error).toBeNull()
    expect(s().rows).toHaveLength(2)
    expect(s().overrides.get(1)).toEqual({ ignored: true })
    expect(s().settings.unclassifiedDrr).toBe(2.5)
  })
})

const validRow = {
  vmName: 'v',
  osName: '',
  numCpus: 1,
  memoryMib: 1,
  provisionedMib: 1,
  inUseMib: 1,
  datacenter: '',
  cluster: '',
  isTemplate: false,
  isPoweredOn: true,
  sourceFormat: 'rvtools',
  vmDescription: '',
  vmFolder: '',
  hwVersion: 1,
  toolsStatus: '',
  peakIops: null,
  avgIops: null,
  peakThroughputMbs: null,
  avgThroughputMbs: null,
  peakLatencyMs: null,
  avgReadLatencyMs: null,
  avgWriteLatencyMs: null,
  iops8kEquivalent: null,
}
