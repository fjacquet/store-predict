import { describe, expect, it } from 'vitest'
import { rowShade } from './rowShade'

describe('rowShade', () => {
  it('fills_proportionally_with_navy_for_classified', () => {
    const s = rowShade(50, 100, false, 'light')
    expect(s).toContain('50%')
    expect(s).toContain('linear-gradient')
    expect(s).not.toContain('249')
  })
  it('uses_gold_for_unclassified', () => {
    expect(rowShade(50, 100, true, 'dark')).toContain('249, 185, 53')
  })
  it('clamps_and_handles_zero_max', () => {
    expect(rowShade(500, 100, false, 'dark')).toContain('100%')
    expect(rowShade(5, 0, false, 'dark')).toContain('0%')
  })
  it('light_is_paler_than_dark', () => {
    const alpha = (s: string) => Number(/rgba\([^)]*,\s*([\d.]+)\)/.exec(s)?.[1])
    expect(alpha(rowShade(80, 100, false, 'light'))).toBeLessThan(
      alpha(rowShade(80, 100, false, 'dark')),
    )
  })
})
