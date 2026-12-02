/**
 * Midnight Executive ECharts theme (light + dark), ported from vatlas and trimmed
 * to what StorePredict charts use. Pure data. zrender cannot parse the oklch()
 * tokens in index.css, so each is its sRGB hex equivalent.
 */
const PRIMARY_500 = '#3245b7' // oklch(45% 0.18 270)
const PRIMARY_300 = '#819ae9' // oklch(70% 0.12 270)
const SURFACE_700 = '#232933' // oklch(28% 0.02 260)
const SURFACE_800 = '#11161f' // oklch(20% 0.02 260)
const SLATE_500 = '#64748b'
const SLATE_400 = '#94a3b8'
const SLATE_200 = '#e2e8f0'

/** Gold accent (--color-accent-500): unclassified marker. */
export const ACCENT_GOLD = '#F9B935'

const variant = (series: string, text: string, grid: string, tipBg: string, tipBorder: string) => ({
  color: [series],
  backgroundColor: 'transparent',
  textStyle: { color: text },
  categoryAxis: {
    axisLine: { lineStyle: { color: text } },
    splitLine: { lineStyle: { color: grid } },
    axisLabel: { color: text },
  },
  valueAxis: {
    axisLine: { lineStyle: { color: text } },
    splitLine: { lineStyle: { color: grid } },
    axisLabel: { color: text },
  },
  tooltip: { backgroundColor: tipBg, borderColor: tipBorder, textStyle: { color: text } },
})

export const MIDNIGHT_EXECUTIVE_LIGHT = variant(
  PRIMARY_500,
  SLATE_500,
  SLATE_200,
  '#ffffff',
  SLATE_200,
)
export const MIDNIGHT_EXECUTIVE_DARK = variant(
  PRIMARY_300,
  SLATE_400,
  SURFACE_700,
  SURFACE_800,
  SURFACE_700,
)
