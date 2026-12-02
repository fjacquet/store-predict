// Limits mirror services/pdf_report.py (_MAX_LOGO_BYTES, _MAX_LOGO_DIMENSION, magic bytes).
const MAX_BYTES = 200 * 1024
const MAX_DIMENSION = 2000
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const JPEG_MAGIC = [0xff, 0xd8, 0xff]

export type LogoErrorCode = 'type' | 'size' | 'magic' | 'dimensions'

export class LogoError extends Error {
  readonly code: LogoErrorCode
  constructor(code: LogoErrorCode) {
    super(`logo_${code}`)
    this.code = code
  }
}

const startsWith = (b: Uint8Array, magic: number[]): boolean => magic.every((m, i) => b[i] === m)

function pngSize(b: Uint8Array): [number, number] | null {
  if (b.length < 24) return null
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  return [v.getUint32(16), v.getUint32(20)]
}

function jpegSize(b: Uint8Array): [number, number] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let i = 2
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null
    const marker = b[i + 1] as number
    if (marker === 0xff) {
      i++
      continue
    }
    // SOF0..SOF15 except DHT(C4), JPG(C8), DAC(CC) carry the frame size
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return i + 9 <= b.length ? [v.getUint16(i + 7), v.getUint16(i + 5)] : null
    }
    i += 2 + v.getUint16(i + 2)
  }
  return null
}

export function validateLogo(
  bytes: Uint8Array,
  filename: string,
): { mime: 'image/png' | 'image/jpeg' } {
  const ext = filename.includes('.') ? (filename.split('.').pop() ?? '').toLowerCase() : ''
  if (ext !== 'png' && ext !== 'jpg' && ext !== 'jpeg') throw new LogoError('type')
  if (bytes.length > MAX_BYTES) throw new LogoError('size')
  const isPng = ext === 'png'
  if (!startsWith(bytes, isPng ? PNG_MAGIC : JPEG_MAGIC)) throw new LogoError('magic')
  const dims = isPng ? pngSize(bytes) : jpegSize(bytes)
  // An unreadable header is rejected like an unreadable image (Pillow would raise).
  if (!dims || dims[0] > MAX_DIMENSION || dims[1] > MAX_DIMENSION) throw new LogoError('dimensions')
  return { mime: isPng ? 'image/png' : 'image/jpeg' }
}
