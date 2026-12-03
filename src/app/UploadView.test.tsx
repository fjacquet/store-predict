import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CONSTRAINTS } from '@/engines/layout/models'
import { serializeSession } from '@/engines/session/sessionFile'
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

  it('six_data_files_error', async () => {
    render(<UploadView />)
    await userEvent.upload(
      input(),
      ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => file(`${n}.xlsx`)),
    )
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

  describe('replacing a reviewed analysis', () => {
    const session = () =>
      new File(
        [
          serializeSession(
            {
              projectName: 'New',
              sourceNames: ['n.xlsx'],
              rows: [],
              overrides: [],
              settings: { storageModel: 'powerstore', unclassifiedDrr: 5 },
              scope: { datacenters: [], clusters: [] },
              layoutConstraints: DEFAULT_CONSTRAINTS,
            },
            new Date(),
          ),
        ],
        's.json',
      )
    const reviewed = () => {
      const st = useSessionStore.getState()
      st.loadRows([], ['old.xlsx'])
      st.setOverride(0, { confirmed: true })
      st.setView('upload')
    }

    it('cancel_keeps_state_confirm_replaces', async () => {
      reviewed()
      render(<UploadView />)
      await userEvent.upload(input(), session())
      const dialog = await screen.findByRole('dialog', { name: /replace/i })
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(useSessionStore.getState().overrides.size).toBe(1)
      expect(useSessionStore.getState().sourceNames).toEqual(['old.xlsx'])

      await userEvent.upload(input(), session())
      await userEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', { name: 'Replace' }),
      )
      await waitFor(() => expect(useSessionStore.getState().sourceNames).toEqual(['n.xlsx']))
      expect(useSessionStore.getState().overrides.size).toBe(0)
    })

    it('no_dialog_without_overrides', async () => {
      useSessionStore.getState().loadRows([], ['old.xlsx'])
      render(<UploadView />)
      await userEvent.upload(input(), session())
      await waitFor(() => expect(useSessionStore.getState().sourceNames).toEqual(['n.xlsx']))
      expect(screen.queryByRole('dialog')).toBeNull()
    })
  })
})
