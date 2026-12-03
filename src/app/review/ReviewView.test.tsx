import { act, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { ReviewView } from './ReviewView'

const vm = {
  rowIndex: 0,
  vmName: 'vm0',
  osName: 'Linux',
  vmDescription: '',
  vmFolder: '',
  provisionedMib: 1048576,
  inUseMib: 1,
  datacenter: 'dc',
  cluster: 'cl',
} as VmRow

describe('ReviewView', () => {
  beforeEach(() => useSessionStore.getState().reset())

  it('shows_empty_state_without_rows', () => {
    render(<ReviewView />)
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText(/no data/i)).toBeInTheDocument()
  })

  it('composes_settings_kpis_and_chart_when_rows_loaded', () => {
    act(() => useSessionStore.getState().loadRows([vm], ['a.xlsx']))
    const { container } = render(<ReviewView />)
    expect(screen.getByRole('progressbar')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /storage model/i })).toBeInTheDocument()
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('shows_duplicate_count_only_when_positive', () => {
    act(() => useSessionStore.getState().loadRows([vm], ['a', 'b'], 2))
    const { unmount } = render(<ReviewView />)
    expect(screen.getByRole('status')).toHaveTextContent(
      '2 VM(s) present in several RVTools files were counted once.',
    )
    unmount()
    act(() => useSessionStore.getState().loadRows([vm], ['a'], 0))
    render(<ReviewView />)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
