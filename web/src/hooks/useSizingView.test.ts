import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { useSizingView } from './useSizingView'

const vm = (rowIndex: number, provisionedMib: number, cluster: string): VmRow =>
  ({
    rowIndex,
    vmName: `vm${rowIndex}`,
    osName: 'Linux',
    vmDescription: '',
    vmFolder: '',
    provisionedMib,
    inUseMib: provisionedMib / 2,
    datacenter: 'dc',
    cluster,
  }) as VmRow

describe('useSizingView', () => {
  beforeEach(() => useSessionStore.getState().reset())

  it('sorts_by_provisioned_desc_and_filters_by_cluster', () => {
    act(() =>
      useSessionStore.getState().loadRows([vm(0, 100, 'a'), vm(1, 300, 'b'), vm(2, 200, 'a')], []),
    )
    const { result } = renderHook(() => useSizingView())
    expect(result.current.inScope.map((r) => r.rowIndex)).toEqual([1, 2, 0])
    expect(result.current.clusters).toEqual(['a', 'b'])
    expect(result.current.maxProvisionedMib).toBe(300)
    expect(result.current.kpis.provisionedMib).toBe(600)
    expect(result.current.kpis.vmCount).toBe(3)

    act(() => useSessionStore.getState().setScope({ datacenters: [], clusters: ['a'] }))
    expect(result.current.inScope.map((r) => r.rowIndex)).toEqual([2, 0])
    expect(result.current.kpis.provisionedMib).toBe(300)
  })

  it('empty_without_rows', () => {
    const { result } = renderHook(() => useSizingView())
    expect(result.current.inScope).toEqual([])
    expect(result.current.kpis.vmCount).toBe(0)
  })
})
