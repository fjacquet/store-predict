import { describe, expect, it } from 'vitest'
import { formatPct, formatRatio, formatTiB } from './format'

describe('format', () => {
  it('formats MiB as TiB with one decimal and locale separator', () => {
    expect(formatTiB(1048576, 'fr')).toMatch(/^1,0\s+TiB$/)
    expect(formatTiB(1048576 * 2.55, 'en')).toBe('2.6 TiB')
  })
  it('formats a ratio as n:1', () => {
    expect(formatRatio(3.4, 'en')).toBe('3.4:1')
    expect(formatRatio(3.4, 'fr')).toBe('3,4:1')
  })
  it('formats a 0..1 fraction as a whole percent', () => {
    expect(formatPct(0.456, 'en')).toBe('46%')
    expect(formatPct(0.456, 'fr')).toMatch(/^46\s+%$/)
  })
})
