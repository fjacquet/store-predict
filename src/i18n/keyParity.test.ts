/**
 * Cross-locale key-parity gate: for every namespace under `locales/en/`,
 * fr/de/it must exist and have exactly the same key paths as en.
 * Namespaces are derived from the directory, so new ones are covered automatically.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const LOCALES = ['fr', 'de', 'it'] as const
const localesDir = resolve(dirname(fileURLToPath(import.meta.url)), 'locales')

const NAMESPACES = readdirSync(resolve(localesDir, 'en'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.replace(/\.json$/, ''))
  .sort()

const flatten = (obj: unknown, prefix = ''): string[] => {
  if (obj === null || typeof obj !== 'object') return [prefix]
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    flatten(v, prefix ? `${prefix}.${k}` : k),
  )
}
const file = (locale: string, ns: string): string => resolve(localesDir, locale, `${ns}.json`)
const load = (locale: string, ns: string): unknown =>
  JSON.parse(readFileSync(file(locale, ns), 'utf8'))

describe('i18n key parity across locales', () => {
  it('has namespaces', () => {
    expect(NAMESPACES.length).toBeGreaterThan(0)
  })
  for (const ns of NAMESPACES) {
    it(`${ns}: exists in every locale with the same keys as en`, () => {
      const en = new Set(flatten(load('en', ns)))
      for (const locale of LOCALES) {
        expect({ locale, ns, exists: existsSync(file(locale, ns)) }).toEqual({
          locale,
          ns,
          exists: true,
        })
        const other = new Set(flatten(load(locale, ns)))
        const missing = [...en].filter((k) => !other.has(k))
        const extra = [...other].filter((k) => !en.has(k))
        expect({ locale, ns, missing, extra }).toEqual({ locale, ns, missing: [], extra: [] })
      }
    })
  }
})
