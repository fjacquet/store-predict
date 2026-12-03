import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/export.json'
import { buildExportStrings } from './exportStrings'

const flatten = (o: unknown, p = ''): string[] =>
  typeof o === 'object' && o !== null
    ? Object.entries(o).flatMap(([k, v]) => flatten(v, p ? `${p}.${k}` : k))
    : [p]

describe('buildExportStrings', () => {
  it('returns_requested_locale_regardless_of_ui_language', async () => {
    await i18n.changeLanguage('fr')
    const de = buildExportStrings('de')
    const fr = buildExportStrings('fr')
    expect(de['sheet.summary']).toBe('Zusammenfassung')
    expect(fr['sheet.summary']).toBe('Résumé')
    expect(i18n.language).toBe('fr')
  })

  it('contains_every_en_key_as_a_string', () => {
    for (const loc of ['en', 'fr', 'de', 'it'] as const) {
      const s = buildExportStrings(loc)
      for (const k of flatten(en)) {
        expect(typeof s[k]).toBe('string')
        expect(s[k]).not.toBe(k)
      }
      expect(Object.keys(s).sort()).toEqual(flatten(en).sort())
    }
  })
})
