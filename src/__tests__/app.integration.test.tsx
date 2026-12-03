import { act, render, renderHook, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import App from '@/App'
import { buildExportStrings } from '@/app/export/exportStrings'
import { DRR_TABLE, RULES } from '@/data/reference'
import { classifyAll } from '@/engines/classify/classify'
import { buildExportModel } from '@/engines/export/model'
import { compact } from '@/engines/export/pptx/primitives'
import { readPptx } from '@/engines/export/pptx/readPptx.test-util'
import { parseSession, serializeSession } from '@/engines/session/sessionFile'
import { calculate } from '@/engines/sizing/calculate'
import { reviewKpis } from '@/engines/sizing/review'
import { formatPct, formatRatio, formatTiB } from '@/format'
import { useHealthView, useLayoutView, useSizingView } from '@/hooks/useSizingView'
import i18n from '@/i18n'
import { useSessionStore } from '@/store/sessionStore'
import { handleExport } from '@/worker/handleExport'
import { handleParse } from '@/worker/handleParse'

const TIB = 1024 * 1024
const workbook = (): ArrayBuffer => {
  const aoa = [
    ['VM', 'Template', 'OS according to the VMware Tools', 'Provisioned MiB', 'In Use MiB'],
    ['sql-prod-01', false, 'Microsoft Windows Server 2019', 2 * TIB, 100],
    ['win-app-01', false, 'Microsoft Windows Server 2022', 3 * TIB, 100],
    ['lnx-web-01', false, 'Red Hat Enterprise Linux 8', 1 * TIB, 100],
    ['odd-01', false, 'Plan 9 from Bell Labs', 0.5 * TIB, 100],
    ['tmpl-01', true, 'Red Hat Enterprise Linux 8', 4 * TIB, 100],
  ]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'vInfo')
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

// What the KPI strip must show, computed straight from the engines.
const expectedKpis = (lng: string) => {
  const s = useSessionStore.getState()
  const rows = [...(s.rows ?? [])]
  const verdicts = classifyAll(RULES, rows, [])
  const summary = calculate(rows, verdicts, s.overrides, s.settings, DRR_TABLE)
  const k = reviewKpis(summary, verdicts, s.overrides)
  return {
    provisioned: formatTiB(k.provisionedMib, lng),
    required: formatTiB(k.requiredMib, lng),
    reviewed: formatPct(k.reviewedPct, lng),
    effective: formatRatio(k.effectiveDrr, lng),
    pct: k.reviewedPct,
  }
}

const proto = HTMLElement.prototype
const own = Object.getOwnPropertyDescriptor(proto, 'offsetHeight')

describe('app integration', () => {
  beforeAll(() => {
    Object.defineProperty(proto, 'offsetHeight', { configurable: true, value: 440 })
    Object.defineProperty(proto, 'offsetWidth', { configurable: true, value: 1200 })
    // @tanstack/virtual-core >= 3.14 sizes the scroller from clientWidth/clientHeight
    Object.defineProperty(proto, 'clientHeight', { configurable: true, value: 440 })
    Object.defineProperty(proto, 'clientWidth', { configurable: true, value: 1200 })
  })
  afterAll(() => {
    if (own) Object.defineProperty(proto, 'offsetHeight', own)
    else Reflect.deleteProperty(proto, 'offsetHeight')
    Reflect.deleteProperty(proto, 'offsetWidth')
    Reflect.deleteProperty(proto, 'clientHeight')
    Reflect.deleteProperty(proto, 'clientWidth')
  })
  beforeEach(async () => {
    useSessionStore.getState().reset()
    await i18n.changeLanguage('en')
  })

  it('upload -> review -> override -> save -> restore -> language switch', async () => {
    const user = userEvent.setup()
    const res = handleParse({ kind: 'parse', files: [{ name: 'x.xlsx', bytes: workbook() }] })
    if (res.kind !== 'ok') throw new Error('parse failed')
    render(<App />)
    act(() => useSessionStore.getState().loadRows(res.rows, ['x.xlsx']))

    // template dropped, largest first
    const rows = (await screen.findAllByRole('row')).slice(1)
    expect(rows).toHaveLength(4)
    expect(within(rows[0] as HTMLElement).getByText('win-app-01')).toBeInTheDocument()

    // unclassified row is gold, classified navy
    const odd = rows.find((r) => within(r).queryByText('odd-01')) as HTMLElement
    expect(odd.getAttribute('style')).toContain('249, 185, 53')
    expect(rows[0]?.getAttribute('style')).toContain('74, 99, 201')

    // KPIs match calculate
    const k0 = expectedKpis('en')
    expect(screen.getByText(k0.provisioned)).toBeInTheDocument()
    expect(screen.getByText(k0.required)).toBeInTheDocument()
    expect(screen.getByText(new RegExp(k0.effective))).toBeInTheDocument()
    expect(k0.pct).toBe(0)

    // PowerVault: required = provisioned
    await user.click(screen.getByRole('button', { name: 'PowerVault' }))
    const kv = expectedKpis('en')
    expect(kv.required).toBe(kv.provisioned)
    expect(screen.getAllByText(kv.required).length).toBeGreaterThanOrEqual(2)

    // confirm two rows -> reviewed % > 0
    await user.click(screen.getByRole('button', { name: 'Confirm win-app-01' }))
    await user.click(screen.getByRole('button', { name: 'Confirm sql-prod-01' }))
    const kr = expectedKpis('en')
    expect(kr.pct).toBeGreaterThan(0)
    expect(screen.getByText(kr.reviewed)).toBeInTheDocument()

    // save -> reset -> restore: identical
    const s = useSessionStore.getState()
    const text = serializeSession(
      {
        projectName: s.projectName,
        sourceNames: s.sourceNames,
        rows: s.rows ?? [],
        overrides: [...s.overrides],
        settings: s.settings,
        scope: s.scope,
        layoutConstraints: s.layoutConstraints,
      },
      new Date(0),
    )
    act(() => useSessionStore.getState().reset())
    act(() => useSessionStore.getState().restoreSession(parseSession(text)))
    expect(expectedKpis('en')).toEqual(kr)
    expect(await screen.findByText(kr.reviewed)).toBeInTheDocument()
    expect(screen.getAllByText(kr.required).length).toBeGreaterThan(0)

    // language switch keeps KPIs
    await act(() => i18n.changeLanguage('it'))
    const ki = expectedKpis('it')
    expect(await screen.findByText(ki.reviewed)).toBeInTheDocument()
    expect(screen.getAllByText(ki.provisioned).length).toBeGreaterThan(0)
  })

  it('concerns and layout screens, preset change, save + restore keeps the preset', async () => {
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    try {
      const user = userEvent.setup()
      const res = handleParse({ kind: 'parse', files: [{ name: 'x.xlsx', bytes: workbook() }] })
      if (res.kind !== 'ok') throw new Error('parse failed')
      render(<App />)
      act(() => useSessionStore.getState().loadRows(res.rows, ['x.xlsx']))

      // Concerns: counts + localized CSV header
      await user.click(screen.getByRole('button', { name: 'Concerns' }))
      for (const s of ['critical', 'warning', 'info'])
        expect(await screen.findByTestId(`count-${s}`)).toHaveTextContent(/^\d+$/)
      await act(() => i18n.changeLanguage('fr'))
      let blob: Blob | null = null
      URL.createObjectURL = (b: Blob | MediaSource) => {
        blob = b as Blob
        return 'blob:test'
      }
      URL.revokeObjectURL = () => {}
      await user.click(screen.getByRole('button', { name: 'Télécharger le CSV' }))
      const csv = await (blob as Blob | null)?.text()
      expect(csv?.split('\r\n')[0]).toContain(i18n.t('concerns:csv.severity', { lng: 'fr' }))
      await act(() => i18n.changeLanguage('en'))

      // Layout: three strategies, one recommended badge, preset changes the DS count
      await user.click(screen.getByRole('button', { name: 'Layout' }))
      const cmp = await screen.findByRole('table', { name: /strategy comparison/i })
      expect(within(cmp).getAllByRole('columnheader')).toHaveLength(4)
      expect(within(cmp).getAllByText('Recommended')).toHaveLength(1)
      const dsCount = () =>
        within(cmp).getByText('Datastore count').closest('tr')?.textContent as string
      const before = dsCount()
      await user.click(screen.getByRole('button', { name: '2 TiB' }))
      expect(dsCount()).not.toBe(before)

      // save -> reset -> restore keeps the preset
      const s = useSessionStore.getState()
      const text = serializeSession(
        {
          projectName: s.projectName,
          sourceNames: s.sourceNames,
          rows: s.rows ?? [],
          overrides: [...s.overrides],
          settings: s.settings,
          scope: s.scope,
          layoutConstraints: s.layoutConstraints,
        },
        new Date(0),
      )
      act(() => useSessionStore.getState().reset())
      act(() => useSessionStore.getState().restoreSession(parseSession(text)))
      expect(useSessionStore.getState().layoutConstraints.maxDsCapacityMib).toBe(2 * TIB)
    } finally {
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
    }
  })

  it('export screen -> pptx + xlsx built through handleExport match the sizing view', async () => {
    const user = userEvent.setup()
    const res = handleParse({ kind: 'parse', files: [{ name: 'x.xlsx', bytes: workbook() }] })
    if (res.kind !== 'ok') throw new Error('parse failed')
    render(<App />)
    act(() => {
      useSessionStore.getState().loadRows(res.rows, ['x.xlsx'])
      useSessionStore.getState().setProjectName('Acme Plan4')
    })
    await user.click(screen.getByRole('button', { name: 'Export' }))
    expect(await screen.findByRole('button', { name: /PowerPoint|PPTX/i })).toBeInTheDocument()

    const { result } = renderHook(() => {
      const view = useSizingView()
      const health = useHealthView(view.summary)
      const constraints = useSessionStore((s) => s.layoutConstraints)
      return { view, health, layout: useLayoutView(view.summary, constraints), constraints }
    })
    const { view, health, layout, constraints } = result.current
    const s = useSessionStore.getState()
    const model = buildExportModel({
      rows: view.inScope,
      summary: view.summary,
      kpis: view.kpis,
      verdicts: view.verdicts,
      overrides: s.overrides,
      settings: s.settings,
      table: DRR_TABLE,
      health,
      layout,
      constraints,
      projectName: s.projectName,
      locale: 'en',
      now: new Date(0),
      logo: null,
      translate: (key, o) => String(i18n.getFixedT('en')(key, o ?? {})),
    })
    const strings = buildExportStrings('en')

    const p = await handleExport({ kind: 'pptx', model, strings })
    const x = await handleExport({ kind: 'xlsx', model, strings })
    if (p.kind !== 'ok' || x.kind !== 'ok') throw new Error('export failed')
    expect(p.filename).toMatch(/\.pptx$/)
    expect(x.filename).toMatch(/\.xlsx$/)

    const deck = readPptx(p.bytes)
    expect(deck.slideCount).toBe(9)
    const all = deck.slideTexts.join('\n')
    expect(all).toContain('Acme Plan4')
    expect(all).toContain(compact(view.kpis.requiredMib, 'en'))

    const wb = XLSX.read(x.bytes, { type: 'array' })
    const sheet = (name: string) =>
      XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name] as XLSX.WorkSheet, { header: 1 })
    const detail = sheet(strings['sheet.vm_detail'] as string)
    // template is out of scope; 4 sized VMs
    expect(detail.length - 1).toBe(view.summary.vms.length)
    expect(detail.length - 1).toBe(4)
    const req = sheet(strings['sheet.summary'] as string).find(
      (r) => r[0] === `${strings['kpi.required_capacity']} (GiB)`,
    )
    expect(req?.[1]).toBeCloseTo(view.kpis.requiredMib / 1024, 6)
  })
})
