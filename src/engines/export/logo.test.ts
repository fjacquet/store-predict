import { describe, expect, it } from 'vitest'
import { LogoError, validateLogo } from './logo'

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const png = (w: number, h: number, pad = 0): Uint8Array => {
  const b = new Uint8Array(33 + pad)
  b.set(PNG_MAGIC)
  const v = new DataView(b.buffer)
  v.setUint32(8, 13)
  b.set([0x49, 0x48, 0x44, 0x52], 12)
  v.setUint32(16, w)
  v.setUint32(20, h)
  return b
}
const jpeg = (w: number, h: number): Uint8Array =>
  // SOI, APP0 (len 4), SOF0 (len 11, precision, h, w)
  Uint8Array.from([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0x00,
    0x04,
    0x00,
    0x00,
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    h >> 8,
    h & 255,
    w >> 8,
    w & 255,
    0x01,
  ])
const code = (fn: () => unknown): string | undefined => {
  try {
    fn()
  } catch (e) {
    return e instanceof LogoError ? e.code : 'other'
  }
}

describe('validateLogo', () => {
  it('accepts_valid_png_and_jpeg', () => {
    expect(validateLogo(png(10, 10), 'a.PNG').mime).toBe('image/png')
    expect(validateLogo(jpeg(40, 20), 'a.jpg').mime).toBe('image/jpeg')
    expect(validateLogo(jpeg(40, 20), 'a.jpeg').mime).toBe('image/jpeg')
  })
  it('rejects_svg_and_other_extensions_as_type', () => {
    expect(code(() => validateLogo(png(1, 1), 'a.svg'))).toBe('type')
    expect(code(() => validateLogo(png(1, 1), 'noext'))).toBe('type')
  })
  it('rejects_over_200KB_as_size', () => {
    expect(code(() => validateLogo(png(1, 1, 200 * 1024), 'a.png'))).toBe('size')
    expect(code(() => validateLogo(png(1, 1, 200 * 1024 - 33), 'a.png'))).toBeUndefined()
  })
  it('rejects_magic_mismatch', () => {
    expect(code(() => validateLogo(jpeg(1, 1), 'a.png'))).toBe('magic')
    expect(code(() => validateLogo(png(1, 1), 'a.jpg'))).toBe('magic')
  })
  it('rejects_dimensions_over_2000', () => {
    expect(code(() => validateLogo(png(2001, 10), 'a.png'))).toBe('dimensions')
    expect(code(() => validateLogo(jpeg(10, 2001), 'a.jpg'))).toBe('dimensions')
    expect(code(() => validateLogo(png(2000, 2000), 'a.png'))).toBeUndefined()
  })
  it('rejects_unparseable_header_as_dimensions', () => {
    expect(code(() => validateLogo(Uint8Array.from(PNG_MAGIC), 'a.png'))).toBe('dimensions')
    expect(code(() => validateLogo(Uint8Array.from([0xff, 0xd8, 0xff]), 'a.jpg'))).toBe(
      'dimensions',
    )
  })
})
