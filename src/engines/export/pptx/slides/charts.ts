import { addFooter, addHeader, byCategory, type Ctx, newSlide } from '../primitives'
import { C, DOUGHNUT_PALETTE, FONT, MONO } from '../theme'

// Python's Sankey picture is dropped; native donut + DRR column only.
export function chartsSlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const slide = newSlide(c)
  addHeader(c, slide, t('deck.charts'))
  const cats = byCategory(m)
  if (cats.length) {
    const labels = cats.map((x) => x.name)
    slide.addChart(
      c.pptx.charts.DOUGHNUT,
      [{ name: 'GiB', labels: [labels], values: cats.map((x) => x.provGib) }],
      {
        x: 0.55,
        y: 1.5,
        w: 6,
        h: 5.3,
        chartColors: DOUGHNUT_PALETTE,
        showLegend: true,
        legendPos: 'r',
        legendFontSize: 9,
        legendFontFace: FONT,
        showPercent: true,
        showValue: false,
        dataLabelFormatCode: '0%',
        dataLabelFontSize: 8,
        dataLabelFontFace: MONO,
        dataLabelFontBold: true,
        dataLabelColor: C.white,
      },
    )
    slide.addChart(
      c.pptx.charts.BAR,
      [
        {
          name: t('table.drr'),
          labels: [labels],
          values: cats.map((x) => Math.round(x.drr * 100) / 100),
        },
      ],
      {
        x: 6.85,
        y: 1.5,
        w: 6,
        h: 5.3,
        barDir: 'col',
        chartColors: [C.primary],
        showLegend: false,
        showValue: true,
        dataLabelFormatCode: '0.0',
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
