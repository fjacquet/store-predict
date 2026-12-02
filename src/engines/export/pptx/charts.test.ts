import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { buildExportStrings } from '@/app/export/exportStrings'
import { buildPptx } from './builder'
import { model } from './model.test-util'
import { DOUGHNUT_PALETTE } from './theme'

const lum = (hex: string): number => {
  const ch = [0, 2, 4].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (ch[0] ?? 0) + 0.7152 * (ch[1] ?? 0) + 0.0722 * (ch[2] ?? 0)
}
const contrastVsWhite = (hex: string): number => 1.05 / (lum(hex) + 0.05)

describe('charts slide doughnut', () => {
  it('white_labels_on_slices_that_all_contrast_with_white', async () => {
    const bytes = await buildPptx(model(), buildExportStrings('en'))
    const files = unzipSync(new Uint8Array(bytes))
    const xml = Object.entries(files)
      .filter(([p]) => /^ppt\/charts\/chart\d+\.xml$/.test(p))
      .map(([, b]) => strFromU8(b))
      .find((x) => x.includes('<c:doughnutChart>'))
    expect(xml).toBeDefined()
    expect(xml).toMatch(/<a:defRPr[^>]*>\s*<a:solidFill><a:srgbClr val="FFFFFF"/)
    for (const c of DOUGHNUT_PALETTE) expect(contrastVsWhite(c), c).toBeGreaterThanOrEqual(4.5)
  })
})
