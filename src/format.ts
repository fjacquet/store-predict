const MIB_PER_TIB = 1024 * 1024

const oneDecimal = (n: number, locale: string): string =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)

/** MiB -> "1.0 TiB" (one decimal, locale separator). */
export const formatTiB = (mib: number, locale: string): string =>
  `${oneDecimal(mib / MIB_PER_TIB, locale)} TiB`

/** DRR -> "3.4:1" (locale decimal separator). */
export const formatRatio = (drr: number, locale: string): string => `${oneDecimal(drr, locale)}:1`

/** Percent 0..100 -> whole-number percent, e.g. 45.6 -> "46%". */
export const formatPct = (p: number, locale: string): string =>
  new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(p / 100)
