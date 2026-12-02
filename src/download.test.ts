import { describe, expect, it } from 'vitest'
import { download } from './download'

describe('download', () => {
  it('clicks_an_anchor_with_the_filename_and_revokes_later', async () => {
    const g = URL as unknown as { createObjectURL: unknown; revokeObjectURL: unknown }
    const orig = [g.createObjectURL, g.revokeObjectURL]
    const revoked: string[] = []
    g.createObjectURL = () => 'blob:x'
    g.revokeObjectURL = (u: string) => revoked.push(u)
    const clicked: string[] = []
    const origClick = HTMLAnchorElement.prototype.click
    HTMLAnchorElement.prototype.click = function () {
      clicked.push(this.download)
    }
    try {
      download('hi', 'a.txt', 'text/plain')
      expect(clicked).toEqual(['a.txt'])
      expect(revoked).toEqual([])
      await new Promise((r) => setTimeout(r, 1100))
      expect(revoked).toEqual(['blob:x'])
    } finally {
      HTMLAnchorElement.prototype.click = origClick
      ;[g.createObjectURL, g.revokeObjectURL] = orig
    }
  })
})
