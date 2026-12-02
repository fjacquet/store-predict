import { formatRatio } from '@/format'
import {
  addFooter,
  addHeader,
  byCategory,
  type Ctx,
  compact,
  newSlide,
  statCard,
} from '../primitives'
import { C, FONT, G } from '../theme'

export function drrStorySlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const slide = newSlide(c)
  addHeader(c, slide, t('deck.drr_story'))
  statCard(
    c,
    slide,
    { label: t('kpi.avg_drr'), value: formatRatio(m.kpis.effectiveDrr, m.locale), accent: C.gold },
    G.margin,
    1.7,
    3.5,
    1.4,
    { valuePt: 30 },
  )
  statCard(
    c,
    slide,
    { label: t('kpi.total_provisioned'), value: compact(m.kpis.provisionedMib, m.locale) },
    G.margin,
    3.35,
    3.5,
    1.3,
  )
  statCard(
    c,
    slide,
    { label: t('kpi.required_capacity'), value: compact(m.kpis.requiredMib, m.locale) },
    G.margin,
    4.85,
    3.5,
    1.3,
  )
  const cats = byCategory(m)
  if (cats.length) {
    const labels = cats.map((x) => x.name)
    slide.addChart(
      c.pptx.charts.BAR,
      [
        { name: t('kpi.provisioned'), labels: [labels], values: cats.map((x) => x.provGib) },
        { name: t('kpi.required'), labels: [labels], values: cats.map((x) => x.reqGib) },
      ],
      {
        x: 4.4,
        y: 1.55,
        w: 8.35,
        h: 5.2,
        barDir: 'col',
        barGrouping: 'clustered',
        chartColors: [C.primary, C.light],
        showLegend: true,
        legendPos: 'b',
        legendFontSize: 10,
        legendFontFace: FONT,
        catAxisLabelFontSize: 9,
        catAxisLabelFontFace: FONT,
        valAxisLabelFontSize: 9,
        valAxisLabelFontFace: 'Consolas',
      },
    )
  }
  addFooter(c, slide, page)
}
