import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('repo layout', () => {
  it('serves icons and theme-init from the root public/', () => {
    expect(readFileSync('index.html', 'utf-8')).toContain('rel="icon"')
    expect(existsSync('public/favicon.svg')).toBe(true)
    expect(existsSync('public/theme-init.js')).toBe(true)
  })
})
