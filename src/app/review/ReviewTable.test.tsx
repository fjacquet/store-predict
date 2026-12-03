import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { useSizingView } from '@/hooks/useSizingView'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { ReviewTable } from './ReviewTable'
import { ReviewView } from './ReviewView'

const mk = (i: number, extra: Partial<VmRow> = {}): VmRow =>
  ({
    rowIndex: i,
    vmName: `vm${i}`,
    osName: 'Linux',
    vmDescription: '',
    vmFolder: '',
    provisionedMib: (i + 1) * 1024 * 1024,
    inUseMib: 1,
    datacenter: 'dc',
    cluster: 'cl',
    peakIops: null,
    ...extra,
  }) as VmRow
function Table() {
  return <ReviewTable view={useSizingView()} />
}
const load = (rows: VmRow[]) => act(() => useSessionStore.getState().loadRows(rows, ['a.xlsx']))
const ov = (i: number) => useSessionStore.getState().overrides.get(i)

// jsdom has no layout: give the scroller a viewport so the virtualizer renders rows.
const proto = HTMLElement.prototype
const own = Object.getOwnPropertyDescriptor(proto, 'offsetHeight')

describe('ReviewTable', () => {
  beforeAll(() => {
    Object.defineProperty(proto, 'offsetHeight', { configurable: true, value: 440 })
    Object.defineProperty(proto, 'offsetWidth', { configurable: true, value: 1200 })
    // @tanstack/virtual-core >= 3.14 sizes the scroller from clientWidth/clientHeight
    Object.defineProperty(proto, 'clientHeight', { configurable: true, value: 440 })
    Object.defineProperty(proto, 'clientWidth', { configurable: true, value: 1200 })
  })
  afterAll(() => {
    if (own) Object.defineProperty(proto, 'offsetHeight', own)
    else Reflect.deleteProperty(proto, 'offsetHeight')
    Reflect.deleteProperty(proto, 'offsetWidth')
    Reflect.deleteProperty(proto, 'clientHeight')
    Reflect.deleteProperty(proto, 'clientWidth')
  })
  beforeEach(() => useSessionStore.getState().reset())

  it('virtualizes_10000_rows_largest_first', () => {
    load(Array.from({ length: 10000 }, (_, i) => mk(i)))
    render(<Table />)
    const rows = screen.getAllByRole('row')
    expect(rows.length).toBeLessThanOrEqual(60)
    expect(rows.length).toBeGreaterThan(2)
    expect(within(rows[1] as HTMLElement).getByText('vm9999')).toBeInTheDocument()
  })

  it('drr_input_validation', async () => {
    const user = userEvent.setup()
    load([mk(0)])
    render(<Table />)
    const input = screen.getByRole('textbox', { name: /DRR/ })
    for (const bad of ['0', '-1', 'abc', '1e9']) {
      await user.clear(input)
      await user.type(input, bad)
      expect(input).toHaveAttribute('aria-invalid', 'true')
      await user.tab()
      expect(ov(0)?.drr).toBeUndefined()
    }
    await user.clear(input)
    await user.type(input, '2.5')
    await user.tab()
    expect(input).not.toHaveAttribute('aria-invalid', 'true')
    expect(ov(0)?.drr).toBe(2.5)
    await user.clear(input)
    await user.tab()
    expect(ov(0)?.drr).toBeUndefined()
  })

  it('confirm_raises_reviewed_pct', async () => {
    const user = userEvent.setup()
    load([mk(0)])
    render(<ReviewView />)
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
    await user.click(screen.getByRole('button', { name: /confirm vm0/i }))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100')
  })

  it('bulk_ignore_greys_rows_and_drops_kpi', async () => {
    const user = userEvent.setup()
    load([mk(0), mk(1), mk(2)])
    render(<ReviewView />)
    expect(screen.getByText('6.0 TiB')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /select vm1/i }))
    await user.click(screen.getByRole('checkbox', { name: /select vm2/i }))
    await user.click(screen.getByRole('button', { name: /^ignore selected/i }))
    expect(screen.queryByText('6.0 TiB')).toBeNull()
    expect(ov(1)?.ignored).toBe(true)
    expect(ov(2)?.ignored).toBe(true)
    expect(ov(0)?.ignored).toBeUndefined()
    const row = screen.getByText('vm2').closest('tr') as HTMLElement
    expect(row).toHaveAttribute('data-ignored', 'true')
    expect(row.className).not.toMatch(/opacity-/) // AA: no text fading
    expect(within(row).getByText('vm2')).toHaveClass('line-through')
    await user.click(screen.getByRole('button', { name: /^un-ignore selected/i }))
    expect(ov(1)?.ignored).toBe(false)
  })

  it('bulk_picker_applies_multi_select_to_all_selected', async () => {
    const user = userEvent.setup()
    load([mk(0), mk(1), mk(2)])
    render(<Table />)
    await user.click(screen.getByRole('checkbox', { name: /select vm1/i }))
    await user.click(screen.getByRole('checkbox', { name: /select vm2/i }))
    await user.click(screen.getByRole('button', { name: /^set workloads/i }))
    await user.click(screen.getByRole('checkbox', { name: /Oracle \(/ }))
    await user.click(screen.getByRole('checkbox', { name: /DB2/ }))
    expect(screen.getByTestId('picker-summary')).toHaveTextContent('1.5:1')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    for (const i of [1, 2])
      expect(ov(i)?.workloads?.map((w) => w.subcategory)).toEqual(['Oracle', 'DB2'])
    expect(ov(0)?.workloads).toBeUndefined()
    const row = screen.getByText('vm1').closest('tr') as HTMLElement
    expect(within(row).getByRole('textbox')).toHaveAttribute('placeholder', '1.5:1')
  })

  it('apply_empty_picker_leaves_no_manual_override', async () => {
    const user = userEvent.setup()
    load([mk(0)])
    render(<Table />)
    await user.click(screen.getByRole('button', { name: /workload.*vm0/i }))
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(ov(0)).toBeUndefined()
  })

  it('picker_close_returns_focus_to_opener', async () => {
    const user = userEvent.setup()
    load([mk(0)])
    render(<Table />)
    const opener = screen.getByRole('button', { name: /workload.*vm0/i })
    await user.click(opener)
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(opener).toHaveFocus()
  })

  it('aria_rowcount_and_rowindex', async () => {
    const user = userEvent.setup()
    load([mk(0), mk(1), mk(2)])
    render(<Table />)
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '4')
    const first = screen.getByText('vm2').closest('tr') as HTMLElement
    expect(first).toHaveAttribute('aria-rowindex', '2')
    await user.type(screen.getByRole('searchbox'), 'vm1')
    expect(screen.getByRole('table')).toHaveAttribute('aria-rowcount', '2')
  })

  it('workload_picker_sets_override', async () => {
    const user = userEvent.setup()
    load([mk(0)])
    render(<Table />)
    await user.click(screen.getByRole('button', { name: /workload.*vm0/i }))
    await user.click(screen.getByRole('checkbox', { name: /DB2/ }))
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(ov(0)?.workloads?.[0]?.subcategory).toBe('DB2')
    expect(screen.getByText('Manual', { selector: 'span' })).toBeInTheDocument()
  })

  it('iops_column_only_when_data', () => {
    load([mk(0)])
    const { unmount } = render(<Table />)
    expect(screen.queryByRole('columnheader', { name: /iops/i })).toBeNull()
    unmount()
    load([mk(0, { peakIops: 100 })])
    render(<Table />)
    expect(screen.getByRole('columnheader', { name: /iops/i })).toBeInTheDocument()
  })

  it('search_filters_rows', async () => {
    const user = userEvent.setup()
    load([mk(0), mk(1)])
    render(<Table />)
    await user.type(screen.getByRole('searchbox'), 'vm1')
    expect(screen.queryByText('vm0')).toBeNull()
    expect(screen.getByText('vm1')).toBeInTheDocument()
  })

  it('scroller_is_a_labelled_focusable_region', () => {
    load([mk(0)])
    render(<Table />)
    const region = screen.getByRole('region', { name: /VM review table/i })
    expect(region).toHaveAttribute('tabindex', '0')
  })

  it('select_all_is_indeterminate_when_partially_selected', async () => {
    const user = userEvent.setup()
    load([mk(0), mk(1)])
    render(<Table />)
    const all = screen.getByRole('checkbox', { name: /select all/i }) as HTMLInputElement
    expect(all.indeterminate).toBe(false)
    await user.click(screen.getByRole('checkbox', { name: /select vm0/i }))
    expect(all.indeterminate).toBe(true)
    await user.click(all)
    expect(all.indeterminate).toBe(false)
    expect(all.checked).toBe(true)
  })
})
