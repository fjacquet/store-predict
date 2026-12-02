import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { ExportView } from './ExportView'

type Mode = 'hang' | 'error'
let mode: Mode
let workers: FakeWorker[]
class FakeWorker {
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  onmessageerror: (() => void) | null = null
  constructor() {
    workers.push(this)
  }
  postMessage() {
    if (mode === 'error') queueMicrotask(() => this.onerror?.())
  }
  terminate() {}
}

const g = globalThis as { Worker: unknown }
const u = URL as unknown as { createObjectURL: unknown; revokeObjectURL: unknown }
let saved: unknown[]
let revoked: string[]
beforeEach(async () => {
  workers = []
  revoked = []
  saved = [g.Worker, u.createObjectURL, u.revokeObjectURL]
  g.Worker = FakeWorker
  u.createObjectURL = () => 'blob:logo'
  u.revokeObjectURL = (x: string) => revoked.push(x)
  await i18n.changeLanguage('en')
  useSessionStore.getState().reset()
})
afterEach(() => {
  ;[g.Worker, u.createObjectURL, u.revokeObjectURL] = saved
})

const vm = (rowIndex: number): VmRow =>
  ({
    rowIndex,
    vmName: `vm-${rowIndex}`,
    osName: 'Linux',
    vmDescription: '',
    vmFolder: '',
    provisionedMib: 2048,
    inUseMib: 1024,
    datacenter: 'dc',
    cluster: 'cl',
    isPoweredOn: true,
    isTemplate: false,
  }) as VmRow
const load = () => act(() => useSessionStore.getState().loadRows([vm(0), vm(1)], ['a.xlsx']))

const pngFile = (name = 'logo.png'): File => {
  const b = new Uint8Array(33)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const v = new DataView(b.buffer)
  v.setUint32(16, 10)
  v.setUint32(20, 10)
  return new File([b], name, { type: 'image/png' })
}

describe('ExportView', () => {
  it('empty_state_without_rows', () => {
    render(<ExportView />)
    expect(screen.getByText('No data to export.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull()
  })

  it('summary_lists_vm_count', () => {
    load()
    render(<ExportView />)
    expect(screen.getByText(/2 VMs, \d+ findings, recommended layout: /)).toBeInTheDocument()
  })

  it('language_defaults_to_ui_language', async () => {
    await i18n.changeLanguage('de')
    load()
    render(<ExportView />)
    expect(screen.getByLabelText('Berichtssprache')).toHaveValue('de')
  })

  it('project_name_edits_update_store', async () => {
    load()
    render(<ExportView />)
    await userEvent.type(screen.getByLabelText('Project name'), 'Acme')
    expect(useSessionStore.getState().projectName).toBe('Acme')
  })

  it('buttons_disabled_and_aria_busy_while_exporting', async () => {
    mode = 'hang'
    load()
    render(<ExportView />)
    await userEvent.click(screen.getByRole('button', { name: 'Download Excel' }))
    const pptx = await screen.findByRole('button', { name: 'Download PowerPoint' })
    await waitFor(() => expect(pptx).toBeDisabled())
    expect(pptx).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Generating…')
  })

  it('failure_shows_alert_and_reenables', async () => {
    mode = 'error'
    load()
    render(<ExportView />)
    await userEvent.click(screen.getByRole('button', { name: 'Download PowerPoint' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Export failed')
    expect(screen.getByRole('button', { name: 'Download PowerPoint' })).toBeEnabled()
  })

  it('valid_logo_previews_and_remove_revokes', async () => {
    load()
    render(<ExportView />)
    await userEvent.upload(screen.getByLabelText(/Company logo/), pngFile())
    expect(await screen.findByAltText('Logo preview')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove logo' }))
    expect(screen.queryByAltText('Logo preview')).toBeNull()
    expect(revoked).toContain('blob:logo')
    expect(screen.getByLabelText(/Company logo/)).toHaveFocus()
  })

  it('invalid_logo_shows_alert_without_preview', async () => {
    load()
    render(<ExportView />)
    // applyAccept off: the accept attribute would filter the file before our validation runs
    await userEvent
      .setup({ applyAccept: false })
      .upload(
        screen.getByLabelText(/Company logo/),
        new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }),
      )
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('PNG or JPEG')
    const input = screen.getByLabelText(/Company logo/)
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input.getAttribute('aria-describedby')).toBe(alert.id)
    expect(screen.queryByAltText('Logo preview')).toBeNull()
  })
})
