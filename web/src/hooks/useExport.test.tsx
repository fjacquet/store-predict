import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ExportResponse } from '@/worker/handleExport'
import { useExport } from './useExport'

let reply: ExportResponse | 'onerror'
let posted: unknown
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  onmessageerror: (() => void) | null = null
  terminated = false
  postMessage(req: unknown) {
    posted = req
    queueMicrotask(() => {
      if (reply === 'onerror') this.onerror?.()
      else this.onmessage?.({ data: reply } as MessageEvent)
    })
  }
  terminate() {
    this.terminated = true
  }
}

const g = globalThis as { Worker: unknown }
const g2 = URL as unknown as { createObjectURL: unknown; revokeObjectURL: unknown }
let saved: unknown[]
beforeEach(() => {
  saved = [g.Worker, g2.createObjectURL, g2.revokeObjectURL]
  g.Worker = FakeWorker
  g2.createObjectURL = () => 'blob:x'
  g2.revokeObjectURL = () => {}
  document.addEventListener('click', prevent)
})
afterEach(() => {
  ;[g.Worker, g2.createObjectURL, g2.revokeObjectURL] = saved
  document.removeEventListener('click', prevent)
})
const prevent = (e: Event) => e.preventDefault()

describe('useExport', () => {
  it('success_toggles_busy_and_leaves_no_error', async () => {
    reply = { kind: 'ok', bytes: new ArrayBuffer(4), filename: 'a.xlsx' }
    const { result } = renderHook(() => useExport())
    let p!: Promise<void>
    act(() => {
      p = result.current.exportAs('xlsx', { locale: 'en', logo: null })
    })
    expect(result.current.busy).toBe(true)
    await act(() => p)
    expect(result.current.busy).toBe(false)
    expect(result.current.error).toBeNull()
    expect((posted as { kind: string }).kind).toBe('xlsx')
  })

  it.each([
    ['build_failed', { kind: 'error', code: 'build_failed' } as ExportResponse],
    ['worker_onerror', 'onerror' as const],
  ])('%s_sets_error_and_clears_busy', async (_n, r) => {
    reply = r
    const { result } = renderHook(() => useExport())
    await act(() => result.current.exportAs('pptx', { locale: 'fr', logo: null }))
    expect(result.current.busy).toBe(false)
    expect(result.current.error).toBeTruthy()
  })
})
