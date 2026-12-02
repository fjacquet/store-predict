import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CONSTRAINTS } from '@/engines/layout/models'
import i18n from '@/i18n'
import { useSessionStore } from '@/store/sessionStore'
import { ConstraintsPanel } from './ConstraintsPanel'

const c = () => useSessionStore.getState().layoutConstraints

describe('ConstraintsPanel', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
    useSessionStore.getState().reset()
  })

  it('preset_8_tib_sets_capacity_in_mib_and_is_pressed', async () => {
    render(<ConstraintsPanel />)
    const b = screen.getByRole('button', { name: '8 TiB' })
    expect(screen.getByRole('button', { name: '4 TiB' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(b)
    expect(c().maxDsCapacityMib).toBe(8 * 1024 * 1024)
    expect(b).toHaveAttribute('aria-pressed', 'true')
  })

  it('shows_current_capacity_as_text', () => {
    useSessionStore.getState().setLayoutConstraints({ maxDsCapacityMib: 6 * 1024 * 1024 })
    render(<ConstraintsPanel />)
    expect(screen.getByText('Current: 6.0 TiB')).toBeInTheDocument()
  })

  it('valid_values_commit_on_blur_and_enter', async () => {
    render(<ConstraintsPanel />)
    const vms = screen.getByLabelText(/max VMs/i)
    await userEvent.clear(vms)
    await userEvent.type(vms, '40')
    expect(c().maxVmsPerDs).toBe(DEFAULT_CONSTRAINTS.maxVmsPerDs) // not before commit
    await userEvent.tab()
    expect(c().maxVmsPerDs).toBe(40)
    const snap = screen.getByLabelText(/snapshot reserve/i)
    await userEvent.clear(snap)
    await userEvent.type(snap, '10{Enter}')
    expect(c().snapshotReservePct).toBe(10)
  })

  it.each([
    [/max VMs/i, '0'],
    [/max VMs/i, '1.5'],
    [/max VMs/i, '501'],
    [/IOPS budget/i, '0'],
    [/IOPS budget/i, 'abc'],
    [/snapshot reserve/i, '100'],
    [/snapshot reserve/i, '-1'],
    [/growth margin/i, '100'],
  ])('rejects_%s_%s', async (label, value) => {
    render(<ConstraintsPanel />)
    const input = screen.getByLabelText(label)
    await userEvent.clear(input)
    await userEvent.type(input, value)
    await userEvent.tab()
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(c()).toEqual(DEFAULT_CONSTRAINTS)
  })

  it('each_field_describes_its_valid_range', () => {
    render(<ConstraintsPanel />)
    const box = screen.getByRole('textbox', { name: /max vms per datastore/i })
    const hint = document.getElementById(box.getAttribute('aria-describedby') as string)
    expect(hint).toHaveTextContent(/1 to 500/)
  })
})
