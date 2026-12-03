import { unzipSync } from 'fflate'
import { hasZipMagic } from './detect'
import { IngestionError } from './errors'

const MAX_UNCOMPRESSED_BYTES = 100 * 1024 * 1024 // _zip_safety.py
const LIVEOPTICS_PATTERN = /^LiveOptics_\d+_VMWARE_\d{2}_\d{2}_\d{4}\.xlsx$/i
const base = (n: string) => n.slice(n.lastIndexOf('/') + 1)
// macOS AppleDouble stubs: __MACOSX/ tree and ._ resource forks are not workbooks.
const isJunk = (n: string) => n.startsWith('__MACOSX/') || base(n).startsWith('._')

/** Port of safe_member_name: rejects empty, absolute, `..` and empty components. */
function assertSafeName(name: string): void {
  const bad = () => new IngestionError('zip_member_name', { name: JSON.stringify(name) })
  // Deliberately stricter than Python: applied to every member, not just the selected one.
  if (!name) throw new IngestionError('zip_member_name', { name: 'empty' })
  const p = name.replace(/\\/g, '/').replace(/\/+$/, '')
  if (p.startsWith('/') || p.split('/').some((c) => c === '..' || c === '')) throw bad()
}

export function extractLiveopticsFromZip(bytes: Uint8Array): { bytes: Uint8Array; name: string } {
  if (!hasZipMagic(bytes)) throw new IngestionError('zip_invalid')

  // Pass 1: central directory only (filter rejects everything, nothing is inflated).
  const names: string[] = []
  let total = 0
  try {
    unzipSync(bytes, {
      filter: (f) => {
        assertSafeName(f.name)
        total += f.originalSize
        if (total > MAX_UNCOMPRESSED_BYTES)
          throw new IngestionError('zip_too_large', {
            limit: MAX_UNCOMPRESSED_BYTES / (1024 * 1024),
          })
        if (!isJunk(f.name)) names.push(f.name)
        return false
      },
    })
  } catch (err) {
    if (err instanceof IngestionError) throw err
    throw new IngestionError('zip_corrupt', {}, String(err))
  }

  const matches = names.filter((n) => LIVEOPTICS_PATTERN.test(base(n)))
  const found = matches.length ? matches : names.filter((n) => n.toLowerCase().endsWith('.xlsx'))
  const name = found[0]
  if (name === undefined) throw new IngestionError('zip_no_xlsx')

  // Pass 2: inflate only the chosen member.
  const out = unzipSync(bytes, { filter: (f) => f.name === name })
  return { bytes: out[name] as Uint8Array, name }
}
