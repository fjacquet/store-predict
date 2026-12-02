import { strFromU8, unzipSync } from 'fflate'

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

export interface ReadPptx {
  slideCount: number
  slideTexts: string[]
  slideXml: string[]
  parts: string[]
}

/** Unzips a .pptx; slideTexts[i] = all <a:t> text of slide i+1 joined by '\n' (numeric slideN order). */
export function readPptx(bytes: ArrayBuffer): ReadPptx {
  const files = unzipSync(new Uint8Array(bytes))
  const slides = Object.keys(files)
    .map((p) => /^ppt\/slides\/slide(\d+)\.xml$/.exec(p))
    .filter((m): m is RegExpExecArray => m !== null)
    .sort((a, b) => Number(a[1]) - Number(b[1]))
  const slideXml = slides.map((m) => strFromU8(files[m[0]] ?? new Uint8Array()))
  const slideTexts = slideXml.map((xml) => {
    return [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => decode(t[1] ?? '')).join('\n')
  })
  return { slideCount: slides.length, slideTexts, slideXml, parts: Object.keys(files) }
}
