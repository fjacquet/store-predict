import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ExportResponse } from '@/worker/handleExport'
import { useExport } from './useExport'

let reply: ExportResponse | 'onerror' | 'onmessageerror' | 'throw'
let posted: unknown
let transferArg: unknown
let workers: FakeWorker[]
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  onmessageerror: (() => void) | null = null
  terminated = false
  constructor() {
    workers.push(this)
  }
  postMessage(req: unknown, transfer?: unknown) {
    if (reply === 'throw') throw new Error('clone failed')
    posted = req
    transferArg = transfer
    queueMicrotask(() => {
      if (reply === 'onerror') this.onerror?.()
      else if (reply === 'onmessageerror') this.onmessageerror?.()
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
  workers = []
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
    expect(workers.map((w) => w.terminated)).toEqual([true])
  })

  it('same_logo_twice_is_cloned_not_transferred_and_stays_intact', async () => {
    reply = { kind: 'ok', bytes: new ArrayBuffer(4), filename: 'a.pptx' }
    const logo = { bytes: new Uint8Array([1, 2, 3]), mime: 'image/png' as const }
    const { result } = renderHook(() => useExport())
    for (let i = 0; i < 2; i++) {
      await act(() => result.current.exportAs('pptx', { locale: 'en', logo }))
      expect((posted as { model: { logo: typeof logo } }).model.logo.bytes.byteLength).toBe(3)
      expect(transferArg).toBeUndefined()
    }
    expect(logo.bytes.byteLength).toBe(3)
  })

  it('double_call_spawns_one_worker', async () => {
    reply = { kind: 'ok', bytes: new ArrayBuffer(4), filename: 'a.xlsx' }
    const { result } = renderHook(() => useExport())
    await act(async () => {
      await Promise.all([
        result.current.exportAs('xlsx', { locale: 'en', logo: null }),
        result.current.exportAs('xlsx', { locale: 'en', logo: null }),
      ])
    })
    expect(workers).toHaveLength(1)
  })

  it.each([
    ['build_failed', { kind: 'error', code: 'build_failed' } as ExportResponse],
    ['worker_onerror', 'onerror' as const],
    ['worker_onmessageerror', 'onmessageerror' as const],
    ['postMessage_throws', 'throw' as const],
  ])('%s_sets_error_and_clears_busy', async (_n, r) => {
    reply = r
    const { result } = renderHook(() => useExport())
    await act(() => result.current.exportAs('pptx', { locale: 'fr', logo: null }))
    expect(result.current.busy).toBe(false)
    expect(result.current.error).toBeTruthy()
    expect(workers.every((w) => w.terminated)).toBe(true)
  })
})
