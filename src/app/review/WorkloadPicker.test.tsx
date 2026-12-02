import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Workload } from '@/engines/sizing/drrTable'
import { WorkloadPicker } from './WorkloadPicker'

const noop = () => {}

describe('WorkloadPicker', () => {
  it('shows_lowest_drr_and_category_and_applies_full_draft', async () => {
    const user = userEvent.setup()
    let applied: Workload[] = []
    render(<WorkloadPicker initial={[]} onApply={(w) => (applied = w)} onClose={noop} />)
    await user.click(screen.getByRole('checkbox', { name: /Oracle \(/ }))
    await user.click(screen.getByRole('checkbox', { name: /DB2/ }))
    expect(screen.getByTestId('picker-summary')).toHaveTextContent('1.5:1')
    expect(screen.getByTestId('picker-summary')).toHaveTextContent('Database')
    expect(applied).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    expect(applied.map((w) => w.subcategory)).toEqual(['Oracle', 'DB2'])
  })
  it('seeds_checked_from_initial', () => {
    render(
      <WorkloadPicker
        initial={[{ category: 'Database', subcategory: 'DB2' }]}
        onApply={noop}
        onClose={noop}
      />,
    )
    expect(screen.getByRole('checkbox', { name: /DB2/ })).toBeChecked()
  })
  it('cancel_event_closes_without_apply', () => {
    let closed = 0
    let applied = 0
    render(<WorkloadPicker initial={[]} onApply={() => applied++} onClose={() => closed++} />)
    fireEvent(
      screen.getByRole('dialog', { hidden: true }),
      new Event('cancel', { cancelable: true }),
    )
    expect(closed).toBe(1)
    expect(applied).toBe(0)
  })
})
