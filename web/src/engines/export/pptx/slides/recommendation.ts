import { formatRatio } from '@/format'
import { addFooter, addHeader, type Ctx, cardGrid, compact, newSlide, num } from '../primitives'
import { C } from '../theme'

export function recommendationSlide(c: Ctx, page: number): void {
  const { model: m, t } = c
  const loc = m.locale
  const slide = newSlide(c)
  addHeader(c, slide, t('deck.recommendation'))
  cardGrid(
    c,
    slide,
    [
      {
        label: t('kpi.required_capacity'),
        value: compact(m.kpis.requiredMib, loc),
        accent: C.gold,
      },
      { label: t('kpi.total_vms'), value: num(m.kpis.vmCount, loc) },
      { label: t('kpi.avg_drr'), value: formatRatio(m.kpis.effectiveDrr, loc) },
    ],
    { top: 1.8, cols: 3, h: 1.5 },
  )
  const f = m.health.findings
  if (f.length) {
    const n = (sev: string) => num(f.filter((x) => x.severity === sev).length, loc)
    cardGrid(
      c,
      slide,
      [
        { label: t('severity.critical'), value: n('critical'), accent: C.red },
        { label: t('severity.warning'), value: n('warning'), accent: C.orange },
        { label: t('severity.info'), value: n('info') },
      ],
      { top: 3.65, cols: 3, h: 1.3 },
    )
  }
  if (m.vms.length > 0 || m.kpis.vmCount > 0) {
    cardGrid(
      c,
      slide,
      [
        {
          label: `${t('deck.layout')} · ${t('strategy.recommended')}`,
          value: t(`strategy.${m.layout.recommended}`),
          mono: false,
        },
      ],
      { top: 5.3, cols: 1, h: 1.3 },
    )
  }
  addFooter(c, slide, page)
}
