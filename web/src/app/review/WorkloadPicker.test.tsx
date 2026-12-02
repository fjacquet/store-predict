import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { Workload } from '@/engines/sizing/drrTable'
import { WorkloadPicker } from './WorkloadPicker'

function Harness({ onClose }: { onClose: () => void }) {
  const [v, setV] = useState<Workload[]>([])
  return <WorkloadPicker value={v} onChange={setV} onClose={onClose} />
}

describe('WorkloadPicker', () => {
  it('shows_lowest_drr_and_category_for_multi_select', async () => {
    const user = userEvent.setup()
    render(<Harness onClose={() => {}} />)
    await user.click(screen.getByRole('checkbox', { name: /Oracle \(/ }))
    await user.click(screen.getByRole('checkbox', { name: /DB2/ }))
    expect(screen.getByTestId('picker-summary')).toHaveTextContent('1.5:1')
    expect(screen.getByTestId('picker-summary')).toHaveTextContent('Database')
  })
  it('esc_closes', async () => {
    const user = userEvent.setup()
    let closed = 0
    render(<Harness onClose={() => closed++} />)
    await user.keyboard('{Escape}')
    expect(closed).toBeGreaterThan(0)
  })
})
