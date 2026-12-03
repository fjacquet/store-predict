import { describe, expect, it } from 'vitest'
import { redirectStubs } from '../../scripts/docs-redirects.mjs'

const reserved = new Set(['index.html', 'assets', 'docs'])

describe('redirectStubs', () => {
  it('redirect_stub_points_to_docs_path', () => {
    const stubs = redirectStubs(['getting-started'], reserved)
    expect(stubs.get('getting-started/index.html')).toContain(
      'url=/store-predict/docs/getting-started/',
    )
  })

  it('nested_pages', () => {
    const stubs = redirectStubs(['adr/index'], reserved)
    expect([...stubs.keys()]).toEqual(['adr/index.html'])
  })

  it('reserved_paths_never_overwritten', () => {
    const stubs = redirectStubs(['assets', 'docs', 'assets/x', '', 'ok'], reserved)
    expect([...stubs.keys()]).toEqual(['ok/index.html'])
  })

  it('unsafe_page_names_skipped', () => {
    expect(redirectStubs(['x"><b'], reserved).size).toBe(0)
  })
})
