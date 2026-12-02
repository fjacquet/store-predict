import { act, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { ConcernsView } from './ConcernsView'

const vm = (rowIndex: number, o: Partial<VmRow> = {}): VmRow =>
  ({
    rowIndex,
    vmName: `vm${rowIndex}`,
    osName: '',
    vmDescription: '',
    vmFolder: '',
    provisionedMib: 100,
    inUseMib: 50,
    datacenter: 'dc',
    cluster: 'c1',
    isPoweredOn: true,
    isTemplate: false,
    numCpus: 2,
    memoryMib: 1024,
    hwVersion: 0,
    toolsStatus: '',
    peakIops: null,
    ...o,
  }) as VmRow

describe('ConcernsView', () => {
  beforeEach(() => useSessionStore.getState().reset())

  it('empty_state_without_rows', () => {
    render(<ConcernsView />)
    expect(screen.getByText(/no data/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /download csv/i })).toBeNull()
  })

  it('shows_no_scope_message_when_every_vm_is_ignored', () => {
    act(() => {
      useSessionStore.getState().loadRows([vm(0)], ['a.xlsx'])
      useSessionStore.getState().setOverride(0, { ignored: true })
    })
    render(<ConcernsView />)
    expect(screen.getByText(/no VMs in scope/i)).toBeInTheDocument()
    expect(screen.queryByText(/looks healthy/i)).toBeNull()
  })

  it('renders_counts_groups_and_csv_button', () => {
    act(() => useSessionStore.getState().loadRows([vm(0), vm(1)], ['a.xlsx']))
    render(<ConcernsView />)
    // vm() has no OS, so the missing_os warning is present
    const warning = screen.getByRole('region', { name: 'Warning' })
    expect(within(warning).getAllByRole('listitem').length).toBeGreaterThan(0)
    expect(within(warning).getByText(/VMs Missing OS Information/)).toBeInTheDocument()
    expect(screen.getByTestId('count-warning').textContent).toBe(
      String(within(warning).getAllByRole('listitem').length),
    )
    expect(screen.getByRole('button', { name: /download csv/i })).toBeInTheDocument()
  })

  it('severity_headings_are_theme_aware', () => {
    act(() => useSessionStore.getState().loadRows([vm(0), vm(1)], ['a.xlsx']))
    render(<ConcernsView />)
    const h = screen.getByRole('heading', { name: 'Warning' })
    expect(h.className).toContain('text-amber-700')
    expect(h.className).toContain('dark:text-accent-500')
  })

  it('localizes_the_no_cluster_sentinel', () => {
    act(() =>
      useSessionStore.getState().loadRows([vm(0, { cluster: '', hwVersion: 10 })], ['a.xlsx']),
    )
    render(<ConcernsView />)
    expect(screen.queryByText(/\(No Cluster\)/)).toBeNull()
    expect(screen.getAllByText(/Cluster: \(No cluster\)/).length).toBeGreaterThan(0)
  })

  it('scope_with_vms_but_none_checked_is_not_reported_healthy', () => {
    act(() => useSessionStore.getState().loadRows([vm(0, { isPoweredOn: false })], ['a.xlsx']))
    render(<ConcernsView />)
    expect(screen.queryByText(/looks healthy/i)).toBeNull()
  })
})
