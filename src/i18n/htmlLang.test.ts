import { describe, expect, it } from 'vitest'
import i18n from './index'

describe('html lang', () => {
  it('is_set_initially_and_follows_languageChanged', async () => {
    expect(document.documentElement.lang).toBe(i18n.language)
    await i18n.changeLanguage('de')
    expect(document.documentElement.lang).toBe('de')
    await i18n.changeLanguage('en')
    expect(document.documentElement.lang).toBe('en')
  })
})
