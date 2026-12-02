import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore } from '@/store/sessionStore'
import { SettingsBar } from './SettingsBar'

const setup = () => render(<SettingsBar datacenters={['DC1', 'DC2']} clusters={['CL1', 'CL2']} />)
const drrInput = () => screen.getByRole('spinbutton') as HTMLInputElement

describe('SettingsBar', () => {
  beforeEach(() => {
    useSessionStore.getState().reset()
  })

  it('storage_model_group_has_three_pressed_buttons', () => {
    setup()
    const group = screen.getByRole('group', { name: /storage model/i })
    expect(group.querySelectorAll('button[aria-pressed]')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'PowerStore' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('clicking_powerflex_updates_store_and_pressed_state', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'PowerFlex' }))
    expect(useSessionStore.getState().settings.storageModel).toBe('powerflex')
    expect(screen.getByRole('button', { name: 'PowerFlex' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: 'PowerStore' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('drr_input_has_bounds', () => {
    setup()
    expect(drrInput()).toHaveAttribute('min', '0.1')
    expect(drrInput()).toHaveAttribute('max', '100')
    expect(drrInput()).toHaveAttribute('step', '0.1')
  })

  it.each(['abc', '0', '150'])('invalid_drr_%s_is_ignored', (v) => {
    setup()
    const before = useSessionStore.getState().settings
    fireEvent.change(drrInput(), { target: { value: v } })
    expect(useSessionStore.getState().settings).toBe(before)
  })

  it('sub_one_drr_is_stored', () => {
    setup()
    fireEvent.change(drrInput(), { target: { value: '0.5' } })
    expect(useSessionStore.getState().settings.unclassifiedDrr).toBe(0.5)
  })

  it('valid_drr_is_stored', () => {
    setup()
    fireEvent.change(drrInput(), { target: { value: '2.5' } })
    expect(useSessionStore.getState().settings.unclassifiedDrr).toBe(2.5)
  })

  it('scope_selects_update_store_and_empty_means_all', async () => {
    setup()
    await userEvent.selectOptions(screen.getByLabelText(/datacenter/i), ['DC2'])
    await userEvent.selectOptions(screen.getByLabelText(/cluster/i), ['CL1', 'CL2'])
    expect(useSessionStore.getState().scope).toEqual({
      datacenters: ['DC2'],
      clusters: ['CL1', 'CL2'],
    })
    await userEvent.deselectOptions(screen.getByLabelText(/datacenter/i), ['DC2'])
    expect(useSessionStore.getState().scope.datacenters).toEqual([])
  })
})

describe('SettingsBar external sync', () => {
  it('drr_input_follows_store_changes_when_not_focused', () => {
    useSessionStore.getState().reset()
    setup()
    act(() => useSessionStore.getState().setSettings({ unclassifiedDrr: 2.5 }))
    expect(drrInput().value).toBe('2.5')
  })

  it('unclassified_drr_input_disabled_unless_powerstore', async () => {
    setup()
    expect(drrInput()).toBeEnabled()
    await userEvent.click(screen.getByRole('button', { name: 'PowerFlex' }))
    expect(drrInput()).toBeDisabled()
    expect(drrInput()).toHaveAttribute('title', expect.stringMatching(/PowerStore/))
    await userEvent.click(screen.getByRole('button', { name: 'PowerStore' }))
    expect(drrInput()).toBeEnabled()
  })
})
