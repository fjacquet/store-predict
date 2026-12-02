import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { useUnloadGuard } from './useUnloadGuard'

const blocked = () => {
  const e = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(e)
  return e.defaultPrevented
}

describe('useUnloadGuard', () => {
  beforeEach(() => useSessionStore.getState().reset())

  it('is_clean_with_rows_and_default_constraints', () => {
    act(() => useSessionStore.getState().loadRows([{ rowIndex: 0 } as VmRow], []))
    renderHook(() => useUnloadGuard())
    expect(blocked()).toBe(false)
  })

  it('is_dirty_once_layout_constraints_leave_defaults', () => {
    act(() => useSessionStore.getState().loadRows([{ rowIndex: 0 } as VmRow], []))
    const { unmount } = renderHook(() => useUnloadGuard())
    act(() => useSessionStore.getState().setLayoutConstraints({ maxVmsPerDs: 10 }))
    expect(blocked()).toBe(true)
    unmount()
  })
})
