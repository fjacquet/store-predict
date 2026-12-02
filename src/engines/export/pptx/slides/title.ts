import { formatRatio } from '@/format'
import {
  addFooter,
  addText,
  type Ctx,
  compact,
  newSlide,
  num,
  statCard,
  toDataUri,
} from '../primitives'
import { C, G } from '../theme'

export function titleSlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const slide = newSlide(c, true)
  addText(slide, 'STOREPREDICT', G.margin, 1.35, G.contentW, 0.4, {
    size: 14,
    bold: true,
    color: C.gold,
  })
  const title = m.projectName || t('report_title')
  addText(slide, title, G.margin, 1.95, G.contentW, 1.3, {
    size: title.length > 50 ? 22 : title.length > 30 ? 28 : 40,
    bold: true,
    color: C.white,
  })
  slide.addShape(c.pptx.ShapeType.rect, {
    x: G.margin,
    y: 3.35,
    w: 2.6,
    h: 0.06,
    fill: { color: C.gold },
    line: { type: 'none' },
  })
  addText(slide, `${t('report_title')}  ·  ${m.generatedAt}`, G.margin, 3.6, G.contentW, 0.5, {
    size: 16,
    color: C.ice,
  })
  const w = (G.contentW - 3 * G.gap) / 4
  const tiles: [string, string][] = [
    [t('kpi.total_vms'), num(m.kpis.vmCount, m.locale)],
    [t('kpi.total_provisioned'), compact(m.kpis.provisionedMib, m.locale)],
    [t('kpi.required_capacity'), compact(m.kpis.requiredMib, m.locale)],
    [t('kpi.avg_drr'), formatRatio(m.kpis.effectiveDrr, m.locale)],
  ]
  for (const [i, [label, value]] of tiles.entries()) {
    statCard(c, slide, { label, value, accent: C.gold }, G.margin + i * (w + G.gap), 4.7, w, 1.5, {
      dark: true,
      valuePt: 24,
    })
  }
  if (m.logo) {
    slide.addImage({
      data: toDataUri(m.logo.bytes, m.logo.mime),
      x: G.w - G.margin - 2,
      y: 0.45,
      w: 2,
      h: 0.7,
      sizing: { type: 'contain', w: 2, h: 0.7 },
    })
  }
  addFooter(c, slide, page, true)
}
