import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { useSessionStore } from '@/store/sessionStore'
import { UploadView } from './UploadView'

let created = 0
class CountingWorker {
  onmessage: unknown = null
  onerror: unknown = null
  constructor() {
    created++
  }
  postMessage() {}
  terminate() {}
}

class FailingWorker {
  static mode: 'onerror' | 'onmessageerror' = 'onerror'
  onmessage: unknown = null
  onerror: (() => void) | null = null
  onmessageerror: (() => void) | null = null
  postMessage() {
    queueMicrotask(() => this[FailingWorker.mode]?.())
  }
  terminate() {}
}

const file = (name: string, size = 10): File => {
  const f = new File(['x'], name)
  Object.defineProperty(f, 'size', { value: size })
  return f
}
const input = (): HTMLInputElement => document.querySelector('input[type=file]') as HTMLInputElement

describe('UploadView', () => {
  beforeEach(() => {
    created = 0
    ;(globalThis as { Worker: unknown }).Worker = CountingWorker
    useSessionStore.getState().reset()
  })

  it('oversize_file_shows_error_and_skips_worker', async () => {
    render(<UploadView />)
    await userEvent.upload(input(), file('big.xlsx', 101 * 1024 * 1024))
    expect(await screen.findByRole('alert')).toHaveTextContent(/100/)
    expect(created).toBe(0)
  })

  it('three_data_files_error', async () => {
    render(<UploadView />)
    await userEvent.upload(input(), [file('a.xlsx'), file('b.xlsx'), file('c.csv')])
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(created).toBe(0)
  })

  it('json_shows_unsupported_until_session_restore', async () => {
    render(<UploadView />)
    await userEvent.upload(input(), file('s.json'))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(created).toBe(0)
  })

  it('project_name_updates_store', async () => {
    render(<UploadView />)
    await userEvent.type(screen.getByRole('textbox'), 'Acme')
    await waitFor(() => expect(useSessionStore.getState().projectName).toBe('Acme'))
  })

  it.each(['onerror', 'onmessageerror'] as const)(
    'worker_%s_shows_read_failed_and_clears_busy',
    async (mode) => {
      FailingWorker.mode = mode
      ;(globalThis as { Worker: unknown }).Worker = FailingWorker
      render(<UploadView />)
      await userEvent.upload(input(), file('a.xlsx'))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        i18n.t('read_failed', { ns: 'upload' }),
      )
      expect(input()).toBeEnabled()
    },
  )

  it('dropped_unsupported_extension_shows_error', async () => {
    render(<UploadView />)
    fireEvent.drop(screen.getByRole('button'), { dataTransfer: { files: [file('notes.txt')] } })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('unsupported_type', { ns: 'upload' }),
    )
    expect(created).toBe(0)
  })
})
