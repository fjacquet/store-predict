import { addFooter, addHeader, byCategory, type Ctx, newSlide } from '../primitives'
import { C, FONT, G, MONO } from '../theme'

export function workloadMixSlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const slide = newSlide(c)
  addHeader(c, slide, t('deck.workload_mix'))
  // BAR plots the first category at the bottom; reverse so the largest is on top.
  const cats = byCategory(m).reverse()
  if (cats.length) {
    slide.addChart(
      c.pptx.charts.BAR,
      [
        {
          name: t('table.provisioned_gib'),
          labels: [cats.map((x) => x.name)],
          values: cats.map((x) => x.provGib),
        },
      ],
      {
        x: G.margin,
        y: G.bodyTop,
        w: G.contentW,
        h: 5.3,
        barDir: 'bar',
        chartColors: [C.primary],
        showLegend: false,
        showValue: true,
        dataLabelFormatCode: '#,##0',
        dataLabelFontSize: 9,
        dataLabelFontFace: MONO,
        dataLabelPosition: 'outEnd',
        catAxisLabelFontSize: 9,
        catAxisLabelFontFace: FONT,
        valAxisLabelFontSize: 9,
        valAxisLabelFontFace: MONO,
      },
    )
  }
  addFooter(c, slide, page)
}
