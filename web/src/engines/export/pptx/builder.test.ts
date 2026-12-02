import { describe, expect, it } from 'vitest'
import { buildExportStrings } from '@/app/export/exportStrings'
import { formatPct, formatRatio, formatTiB } from '@/format'

import type { ExportModel } from '../model'
import { buildPptx } from './builder'
import { model } from './model.test-util'
import { readPptx } from './readPptx.test-util'

const build = async (m: ExportModel) => readPptx(await buildPptx(m, buildExportStrings(m.locale)))
const S = buildExportStrings('en')
const T = (k: string): string => S[k] ?? `MISSING:${k}`
const NOTE = T('layout.no_perf_note')

describe('buildPptx', () => {
  it('full_model_has_9_slides_in_python_order', async () => {
    const { slideCount, slideTexts } = await build(model())
    expect(slideCount).toBe(9)
    const heads = [
      T('report_title'),
      T('deck.exec_summary'),
      T('deck.drr_story'),
      T('deck.workload_mix'),
      T('deck.recommendation'),
      T('deck.breakdown'),
      T('deck.layout'),
      T('deck.health'),
      T('deck.charts'),
    ]
    heads.forEach((h, i) => {
      expect(slideTexts[i], `slide ${i + 1}`).toContain(h)
    })
  })

  it('no_findings_drops_findings_slide', async () => {
    const m = model()
    const r = await build({ ...m, health: { ...m.health, findings: [] } })
    expect(r.slideCount).toBe(8)
    expect(r.slideTexts.some((t) => t.includes(T('deck.health')))).toBe(false)
  })

  it('zero_vms_drops_layout_slide_and_stays_valid', async () => {
    const m = model()
    const r = await build({
      ...m,
      kpis: { ...m.kpis, vmCount: 0, provisionedMib: 0, requiredMib: 0, effectiveDrr: 0 },
      groups: [],
      layout: { ...m.layout, proposals: [] },
    })
    expect(r.slideCount).toBe(8)
    expect(r.slideTexts.some((t) => t.includes(T('deck.layout')))).toBe(false)
  })

  it('deck_locale_wins_over_ui_language', async () => {
    const r = await build(model({}, 'de'))
    expect(r.slideTexts[0]).toContain(buildExportStrings('de').report_title ?? '')
    expect(buildExportStrings('de').report_title ?? '').not.toBe(T('report_title'))
  })

  it('hostile_project_name_is_verbatim', async () => {
    const r1 = await build(model({ projectName: '=HYPERLINK("x")' }))
    expect(r1.slideTexts[0]).toContain('=HYPERLINK("x")')
    const r2 = await build(model({ projectName: '<b>&' }))
    expect(r2.slideTexts[0]).toContain('<b>&')
  })

  it('logo_adds_media_part_and_none_adds_none', async () => {
    const png = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ),
      (c) => c.charCodeAt(0),
    )
    const withLogo = await build(model({ logo: { bytes: png, mime: 'image/png' } }))
    expect(withLogo.parts.some((p) => p.startsWith('ppt/media/'))).toBe(true)
    const without = await build(model())
    expect(without.parts.some((p) => p.startsWith('ppt/media/'))).toBe(false)
  })

  it('kpi_numerals_use_deck_locale', async () => {
    const m = model({}, 'fr')
    const r = await build(m)
    expect(r.slideTexts[1]).toContain(formatTiB(m.kpis.requiredMib, 'fr'))
    expect(r.slideTexts[1]).toContain(formatRatio(m.kpis.effectiveDrr, 'fr'))
    expect(r.slideTexts[1]).toContain(formatPct(m.kpis.reviewedPct, 'fr'))
  })

  it('no_perf_note_only_without_performance_data', async () => {
    const m = model()
    const no = await build({ ...m, layout: { ...m.layout, hasPerformanceData: false } })
    expect(no.slideTexts[6]).toContain(NOTE)
    const yes = await build(m)
    expect(yes.slideTexts[6]).not.toContain(NOTE)
  })
})
