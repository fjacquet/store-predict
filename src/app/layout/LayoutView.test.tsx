import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { LayoutView } from './LayoutView'

const vm = (rowIndex: number, provisionedMib: number, osName = 'Linux'): VmRow =>
  ({
    rowIndex,
    vmName: `vm-${rowIndex}`,
    osName,
    vmDescription: '',
    vmFolder: '',
    provisionedMib,
    inUseMib: provisionedMib / 2,
    datacenter: 'dc',
    cluster: 'cl',
    isPoweredOn: true,
    isTemplate: false,
  }) as VmRow

const load = (rows: VmRow[]) => act(() => useSessionStore.getState().loadRows(rows, ['a.xlsx']))

describe('LayoutView', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
    useSessionStore.getState().reset()
  })

  it('empty_state_without_rows', () => {
    render(<LayoutView />)
    expect(screen.getByText(/no data/i)).toBeInTheDocument()
  })

  it('no_in_scope_vms_shows_message_not_tables', () => {
    load([vm(0, 1024)])
    act(() => useSessionStore.getState().setScope({ datacenters: ['nope'], clusters: [] }))
    render(<LayoutView />)
    expect(screen.getByText(/no VMs in scope/i)).toBeInTheDocument()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('recommended_badge_uses_primary_not_status_colour', () => {
    load([vm(0, 1024), vm(1, 2048)])
    render(<LayoutView />)
    const cls = screen.getByText('Recommended').className
    expect(cls).toContain('bg-primary-900')
    expect(cls).not.toContain('util-')
  })

  it('comparison_has_one_column_per_strategy_and_badges_the_recommended_one', () => {
    load([vm(0, 1024), vm(1, 2048)])
    render(<LayoutView />)
    const table = screen.getByRole('table', { name: /strategy comparison/i })
    const heads = within(table).getAllByRole('columnheader')
    expect(heads).toHaveLength(4)
    expect(heads[1]).toHaveTextContent(/^ConsolidationRecommended/)
    expect(heads[2]).toHaveTextContent(/^Performance/)
    expect(heads[3]).toHaveTextContent(/^Uniform/)
    expect(within(table).getAllByText('Recommended')).toHaveLength(1)
    expect(within(table).getByText('Oversized VMs')).toBeInTheDocument()
    expect(heads[1]).toHaveAttribute('data-recommended', 'true')
  })

  it('tabs_switch_the_datastore_table_with_arrow_keys', async () => {
    load([vm(0, 1024), vm(1, 2048)])
    render(<LayoutView />)
    const tabs = screen.getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Consolidation')
    tabs[0]?.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Performance')
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
  })

  it('datastore_rows_expand_to_vm_names', async () => {
    load([vm(0, 1024)])
    render(<LayoutView />)
    const panel = screen.getByRole('tabpanel')
    expect(within(panel).queryByText('vm-0')).toBeNull()
    await userEvent.click(within(panel).getByRole('button', { name: /show vms of/i }))
    expect(within(panel).getByText('vm-0')).toBeInTheDocument()
  })

  it('constraint_change_regenerates_proposals', async () => {
    load([vm(0, 1024), vm(1, 1024)])
    render(<LayoutView />)
    const panel = () => screen.getByRole('tabpanel')
    expect(within(panel()).getAllByRole('row')).toHaveLength(2) // header + 1 DS
    const vms = screen.getByLabelText(/max VMs/i)
    await userEvent.clear(vms)
    await userEvent.type(vms, '1{Enter}')
    expect(within(panel()).getAllByRole('row')).toHaveLength(3)
  })

  it('shows_no_performance_data_note_only_without_peak_iops', () => {
    load([vm(0, 1024)])
    const { unmount } = render(<LayoutView />)
    expect(screen.getByRole('note')).toHaveTextContent(
      /estimated per workload from the IOPS defaults/,
    )
    unmount()
    act(() => useSessionStore.getState().reset())
    load([{ ...vm(0, 1024), peakIops: 20 } as VmRow])
    render(<LayoutView />)
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('datastore_detail_defaults_to_recommended_strategy', () => {
    load([vm(0, 1024), vm(1, 2048)])
    render(<LayoutView />)
    const rec = screen.getAllByRole('columnheader').find((h) => h.dataset.recommended === 'true')
    const tab = screen.getByRole('tab', { selected: true })
    expect(rec?.textContent).toContain(tab.textContent)
  })
})
