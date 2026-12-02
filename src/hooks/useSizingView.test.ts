import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { useHealthView, useLayoutView, useSizingView } from './useSizingView'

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

  it('verdicts_identity_stable_across_override_settings_scope_changes', () => {
    act(() => useSessionStore.getState().loadRows([vm(0, 100, 'a'), vm(1, 300, 'b')], []))
    const { result } = renderHook(() => useSizingView())
    const verdicts = result.current.verdicts
    const summary = result.current.summary
    act(() => useSessionStore.getState().setOverride(0, { confirmed: true }))
    expect(result.current.summary).not.toBe(summary)
    expect(result.current.verdicts).toBe(verdicts)
    act(() => useSessionStore.getState().setSettings({ unclassifiedDrr: 3 }))
    act(() => useSessionStore.getState().setScope({ datacenters: [], clusters: ['a'] }))
    expect(result.current.verdicts).toBe(verdicts)
  })

  it('max_provisioned_counts_in_scope_rows_only', () => {
    act(() => useSessionStore.getState().loadRows([vm(0, 100, 'a'), vm(1, 300, 'b')], []))
    act(() => useSessionStore.getState().setScope({ datacenters: [], clusters: ['a'] }))
    const { result } = renderHook(() => useSizingView())
    expect(result.current.maxProvisionedMib).toBe(100)
  })
})

const useBoth = () => {
  const view = useSizingView()
  const constraints = useSessionStore((s) => s.layoutConstraints)
  return {
    view,
    health: useHealthView(view.summary),
    layout: useLayoutView(view.summary, constraints),
  }
}

describe('useSizingView health and layout split', () => {
  beforeEach(() => useSessionStore.getState().reset())

  it('sizing_view_has_no_health_or_layout_keys', () => {
    act(() => useSessionStore.getState().loadRows([vm(0, 100, 'a')], []))
    const { result } = renderHook(() => useSizingView())
    expect(Object.keys(result.current)).not.toContain('health')
    expect(Object.keys(result.current)).not.toContain('proposals')
    expect(Object.keys(result.current)).not.toContain('recommended')
  })

  it('verdicts_identity_reused_across_mounts_with_same_rows', () => {
    act(() => useSessionStore.getState().loadRows([vm(0, 100, 'a')], []))
    const a = renderHook(() => useSizingView())
    const b = renderHook(() => useSizingView())
    expect(b.result.current.verdicts).toBe(a.result.current.verdicts)
    a.unmount()
    const c = renderHook(() => useSizingView())
    expect(c.result.current.verdicts).toBe(b.result.current.verdicts)
  })

  it('layout_result_is_stable_across_rerender_and_follows_constraints', () => {
    act(() => useSessionStore.getState().loadRows([vm(0, 100, 'a'), vm(1, 300, 'b')], []))
    const { result, rerender } = renderHook(() => useBoth())
    const first = result.current.layout
    rerender()
    expect(result.current.layout).toBe(first)
    expect(first.proposals.map((p) => p.strategy)).toEqual([
      'consolidation',
      'performance',
      'uniform',
    ])
    expect(first.recommended).toBe('consolidation')
    expect(first.hasPerformanceData).toBe(false)
    act(() => useSessionStore.getState().setLayoutConstraints({ maxVmsPerDs: 1 }))
    expect(result.current.layout.proposals[0]?.metrics.totalDsCount).toBe(2)
  })

  it('has_performance_data_when_any_vm_has_peak_iops', () => {
    act(() =>
      useSessionStore.getState().loadRows([{ ...vm(0, 100, 'a'), peakIops: 10 } as VmRow], []),
    )
    const { result } = renderHook(() => useBoth())
    expect(result.current.layout.hasPerformanceData).toBe(true)
  })

  it('health_reacts_to_override_and_ignores_ignored_rows', () => {
    const odd = (i: number) => ({
      ...vm(i, 100, 'a'),
      osName: 'Plan9',
      vmName: `zz${i}`,
      isPoweredOn: true,
      isTemplate: false,
    })
    act(() => useSessionStore.getState().loadRows([odd(0), odd(1), odd(2)], []))
    const { result } = renderHook(() => useBoth())
    const has = () =>
      result.current.health.findings.some((f) => f.checkId === 'sizing_risk.high_unknown_ratio')
    expect(has()).toBe(true)
    act(() => {
      for (const i of [0, 1, 2])
        useSessionStore
          .getState()
          .setOverride(i, { workloads: [{ category: 'VDI', subcategory: 'Instant Clone' }] })
    })
    expect(has()).toBe(false)
    act(() => {
      for (const i of [0, 1, 2]) useSessionStore.getState().setOverride(i, { ignored: true })
    })
    expect(result.current.health.hasData).toBe(false)
  })
})
