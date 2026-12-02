import { describe, expect, it } from 'vitest'
import { ZodError } from 'zod'
import rulesJson from '@/data/rules.json'
import { loadRules } from './rules'

describe('loadRules', () => {
  const rules = loadRules(rulesJson)

  it('loads every rule, sorted by priority', () => {
    expect(rules).toHaveLength((rulesJson as unknown[]).length)
    expect(rules[0]?.priority).toBeLessThanOrEqual(rules[rules.length - 1]?.priority ?? 0)
  })

  it('compiles every pattern case-insensitively', () => {
    for (const r of rules) {
      for (const re of [...r.vmName, ...r.os, ...r.folder]) {
        expect(re).toBeInstanceOf(RegExp)
        expect(re.flags).toBe('iu')
      }
    }
  })

  it('throws ZodError on invalid rule', () => {
    const bad = { ...(rulesJson as object[])[0], priority: 'x' }
    expect(() => loadRules([bad])).toThrow(ZodError)
  })
})
