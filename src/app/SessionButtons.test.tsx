import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CONSTRAINTS } from '@/engines/layout/models'
import { parseSession, SessionFileError, serializeSession } from '@/engines/session/sessionFile'
import { useSessionStore } from '@/store/sessionStore'
import type { VmRow } from '@/types'
import { SessionButtons } from './SessionButtons'

const s = () => useSessionStore.getState()

describe('SessionButtons', () => {
  beforeEach(() => act(() => s().reset()))

  it('hidden_until_rows_loaded', () => {
    render(<SessionButtons />)
    expect(screen.queryByRole('button')).toBeNull()
    act(() => s().loadRows([], []))
    expect(screen.getByRole('button', { name: /save session/i })).toBeInTheDocument()
  })

  it('save_downloads_a_parseable_file_named_for_the_project', async () => {
    let blob: Blob | undefined
    let name = ''
    const { createObjectURL, revokeObjectURL } = URL
    URL.createObjectURL = (b) => {
      blob = b as Blob
      return 'blob:x'
    }
    let revoked = 0
    URL.revokeObjectURL = () => {
      revoked++
    }
    const click = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      name = this.download
    }
    try {
      act(() => {
        s().setProjectName('Acme')
        s().loadRows([{ rowIndex: 0 } as VmRow], ['a.xlsx'])
      })
      render(<SessionButtons />)
      fireEvent.click(screen.getByRole('button', { name: /save session/i }))
      expect(revoked).toBe(0) // deferred past the click
      await new Promise((r) => setTimeout(r, 1100))
      expect(revoked).toBe(1)
      expect(name).toMatch(/^storepredict-acme-\d{8}\.json$/)
      expect(JSON.parse(await (blob as Blob).text()).projectName).toBe('Acme')
    } finally {
      URL.createObjectURL = createObjectURL
      URL.revokeObjectURL = revokeObjectURL
      HTMLAnchorElement.prototype.click = click
    }
  })
})

describe('restoreSession', () => {
  const row = (i: number) => ({ rowIndex: i }) as VmRow
  const text = (settings: object) =>
    JSON.stringify({
      ...JSON.parse(
        serializeSession(
          {
            projectName: 'P',
            sourceNames: [],
            rows: [],
            overrides: [],
            settings: { storageModel: 'powerstore', unclassifiedDrr: 5 },
            scope: { datacenters: [], clusters: [] },
            layoutConstraints: DEFAULT_CONSTRAINTS,
          },
          new Date(),
        ),
      ),
      settings,
    })

  beforeEach(() => act(() => s().reset()))

  it('replaces_rows_and_overrides_atomically', () => {
    s().loadRows([row(0), row(1)], ['old.xlsx'])
    s().setOverride(1, { confirmed: true })
    s().restoreSession({
      app: 'store-predict',
      schemaVersion: 1,
      savedAt: '',
      projectName: 'P',
      sourceNames: ['n.xlsx'],
      rows: [row(0)],
      overrides: [[0, { ignored: true }]],
      settings: { storageModel: 'powerflex', unclassifiedDrr: 2.5 },
      scope: { datacenters: ['d'], clusters: [] },
      layoutConstraints: DEFAULT_CONSTRAINTS,
    })
    expect([...s().overrides]).toEqual([[0, { ignored: true }]])
    expect(s().rows).toHaveLength(1)
    expect(s().settings.unclassifiedDrr).toBe(2.5)
    expect(s().projectName).toBe('P')
  })

  it('failed_parse_leaves_state_untouched', () => {
    s().loadRows([row(0)], ['old.xlsx'])
    s().setOverride(0, { confirmed: true })
    expect(() =>
      s().restoreSession(parseSession(text({ storageModel: 'x', unclassifiedDrr: 5 }))),
    ).toThrow(SessionFileError)
    expect(s().rows).toHaveLength(1)
    expect(s().overrides.get(0)).toEqual({ confirmed: true })
    expect(s().sourceNames).toEqual(['old.xlsx'])
  })
})
