import type { ExportLocale, ExportStrings } from '@/engines/export/model'
import i18n from '@/i18n'

const flatten = (o: unknown, p = ''): Array<[string, string]> =>
  typeof o === 'object' && o !== null
    ? Object.entries(o).flatMap(([k, v]) => flatten(v, p ? `${p}.${k}` : k))
    : [[p, String(o)]]

/** Every deck/workbook label in `locale` (independent of the UI language), un-interpolated. */
export function buildExportStrings(locale: ExportLocale): ExportStrings {
  const bundle = i18n.getResourceBundle('en', 'export')
  const t = i18n.getFixedT(locale, 'export')
  return Object.fromEntries(flatten(bundle).map(([k]) => [k, t(k)]))
}
