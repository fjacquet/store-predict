import { describe, expect, it } from 'vitest'
import { pyToJsRegexSource } from './pyRegex'

const re = (s: string) => new RegExp(pyToJsRegexSource(s), 'iu')

describe('pyToJsRegexSource', () => {
  it('unescapes identity escapes outside classes', () => {
    expect(pyToJsRegexSource('A\\-B\\ C\\#')).toBe('A-B C#')
    expect(re('SAP\\-').test('sap-1')).toBe(true)
  })
  it('translates \\A and \\Z anchors', () => {
    expect(re('\\AACME[-_]\\Z').test('acme-')).toBe(true)
    expect(re('\\AACME[-_]\\Z').test('xacme-')).toBe(false)
    expect(() => pyToJsRegexSource('[\\Z]')).toThrow(/not supported/)
  })
  it('translates Python named groups and backreferences', () => {
    expect(pyToJsRegexSource('(?P<x>ab)(?P=x)')).toBe('(?<x>ab)\\k<x>')
    expect(re('(?P<x>ab)-(?P=x)').test('ab-ab')).toBe(true)
  })
  it('keeps syntax escapes', () => {
    expect(re('a\\.b').test('axb')).toBe(false)
    expect(re('a\\.b').test('a.b')).toBe(true)
  })
  it('escapes hyphen inside classes only', () => {
    expect(pyToJsRegexSource('[\\-_]EX')).toBe('[\\-_]EX')
    expect(re('[\\-_]EX\\d').test('a-EX1')).toBe(true)
  })
  it('\\b is Unicode-aware', () => {
    expect(re('\\bDB2\\b').test('DB2-Bâle')).toBe(true)
    expect(re('\\bDB2\\b').test('ÉDB2')).toBe(false)
    expect(re('\\bDB2\\b').test('DB2é')).toBe(false)
  })
  it('\\B is the negation', () => {
    expect(re('a\\Bb').test('ab')).toBe(true)
    expect(re('a\\Bb').test('a b')).toBe(false)
  })
  it('\\w and \\d outside and inside a class', () => {
    expect(re('^\\w+$').test('École_1')).toBe(true)
    expect(re('^[\\w-]+$').test('É-1')).toBe(true)
    expect(re('^\\d$').test('٣')).toBe(true)
  })
  it('rejects unsupported negated shorthands in a class', () => {
    expect(() => pyToJsRegexSource('[\\W]')).toThrow()
  })
})
