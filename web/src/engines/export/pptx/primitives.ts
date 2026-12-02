import type PptxGenJS from 'pptxgenjs-plus'
import { formatTiB } from '@/format'
import type { ExportModel } from '../model'
import { C, FONT, G, MONO } from './theme'

export type Pptx = PptxGenJS
export type Slide = ReturnType<PptxGenJS['addSlide']>
export interface Ctx {
  pptx: Pptx
  model: ExportModel
  t: (key: string) => string
}
export type Card = { label: string; value: string; accent?: string; mono?: boolean }

export const num = (n: number, locale: string, digits = 0): string =>
  new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n)

/** Single-unit capacity: GiB under 1 TiB, else TiB (as the Python deck's _compact). */
export function compact(mib: number, locale: string): string {
  return mib >= 1024 * 1024 ? formatTiB(mib, locale) : `${num(mib / 1024, locale)} GiB`
}

export function newSlide(c: Ctx, dark = false): Slide {
  const slide = c.pptx.addSlide()
  slide.background = { color: dark ? C.primary : C.canvas }
  return slide
}

export function addHeader(c: Ctx, slide: Slide, heading: string): void {
  slide.addShape(c.pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: G.w,
    h: G.band,
    fill: { color: C.primary },
    line: { type: 'none' },
  })
  slide.addText(heading, {
    x: G.margin,
    y: 0,
    w: G.contentW,
    h: G.band,
    fontFace: FONT,
    fontSize: 26,
    bold: true,
    color: C.white,
    valign: 'middle',
    margin: 0,
  })
  slide.addShape(c.pptx.ShapeType.rect, {
    x: 0,
    y: G.band,
    w: G.w,
    h: 0.05,
    fill: { color: C.gold },
    line: { type: 'none' },
  })
}

export function addFooter(c: Ctx, slide: Slide, page: number, onDark = false): void {
  const parts = [
    'StorePredict',
    ...(c.model.projectName ? [c.model.projectName] : []),
    c.model.generatedAt,
    String(page),
  ]
  slide.addText(parts.join('  ·  '), {
    x: G.margin,
    y: G.footerTop,
    w: G.contentW,
    h: 0.3,
    fontFace: FONT,
    fontSize: 9,
    color: onDark ? C.ice : C.muted,
    margin: 0,
  })
}

export function addText(
  slide: Slide,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { size?: number; bold?: boolean; color?: string } = {},
): void {
  slide.addText(text, {
    x,
    y,
    w,
    h,
    fontFace: FONT,
    fontSize: o.size ?? 18,
    bold: o.bold ?? false,
    color: o.color ?? C.ink,
    margin: 0,
    valign: 'top',
  })
}

export function statCard(
  c: Ctx,
  slide: Slide,
  card: Card,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { dark?: boolean; valuePt?: number } = {},
): void {
  const dark = o.dark ?? false
  slide.addShape(c.pptx.ShapeType.rect, {
    x,
    y,
    w,
    h,
    fill: { color: dark ? C.deep : C.white },
    line: dark ? { type: 'none' } : { color: C.line, width: 0.75 },
  })
  slide.addShape(c.pptx.ShapeType.rect, {
    x,
    y,
    w: 0.09,
    h,
    fill: { color: card.accent ?? C.primary },
    line: { type: 'none' },
  })
  slide.addText(
    [
      {
        text: card.label,
        options: { fontFace: FONT, fontSize: 11, color: dark ? C.ice : C.muted, breakLine: true },
      },
      {
        text: card.value,
        options: {
          fontFace: card.mono === false ? FONT : MONO,
          fontSize: o.valuePt ?? 22,
          bold: true,
          color: dark ? C.gold : C.ink,
        },
      },
    ],
    { x: x + 0.24, y, w: w - 0.3, h, valign: 'middle', margin: 0 },
  )
}

export function cardGrid(
  c: Ctx,
  slide: Slide,
  cards: Card[],
  o: { top: number; cols: number; h: number; rowGap?: number },
): void {
  const w = (G.contentW - (o.cols - 1) * G.gap) / o.cols
  cards.forEach((card, i) => {
    const x = G.margin + (i % o.cols) * (w + G.gap)
    const y = o.top + Math.floor(i / o.cols) * (o.h + (o.rowGap ?? 0.35))
    statCard(c, slide, card, x, y, w, o.h)
  })
}

export function addTable(
  slide: Slide,
  rows: string[][],
  o: { y?: number; numericFrom?: number; colW?: number[]; size?: number; rowH?: number } = {},
): void {
  const numericFrom = o.numericFrom ?? 1
  const size = o.size ?? 11
  const data = rows.map((row, r) =>
    row.map((text, col) => {
      const numeric = col >= numericFrom
      return {
        text,
        options: {
          fontFace: r > 0 && numeric ? MONO : FONT,
          fontSize: r === 0 ? size + 1 : size,
          bold: r === 0,
          color: r === 0 ? C.white : C.ink,
          fill: { color: r === 0 ? C.primary : r % 2 ? C.white : C.zebra },
          align: numeric ? ('right' as const) : ('left' as const),
          valign: 'middle' as const,
        },
      }
    }),
  )
  slide.addTable(data, {
    x: G.margin,
    y: o.y ?? G.bodyTop,
    w: G.contentW,
    colW: o.colW,
    rowH: o.rowH ?? 0.32,
    margin: [0.04, 0.1, 0.04, 0.1],
  })
}

// btoa on a binary string works in browsers, workers and Node (no Buffer).
export function toDataUri(bytes: Uint8Array, mime: string): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `${mime};base64,${btoa(bin)}`
}

/** Aggregate groups by category (merging per-DRR splits), provisioned desc, as in pptx_charts._by_category. */
export function byCategory(
  model: ExportModel,
): { name: string; provGib: number; reqGib: number; drr: number }[] {
  const m = new Map<string, { prov: number; req: number }>()
  for (const g of model.groups) {
    const e = m.get(g.category) ?? { prov: 0, req: 0 }
    e.prov += g.provisionedMib
    e.req += g.requiredMib
    m.set(g.category, e)
  }
  return [...m]
    .map(([name, e]) => ({
      name,
      provGib: e.prov / 1024,
      reqGib: e.req / 1024,
      drr: e.req ? e.prov / e.req : 0,
    }))
    .sort((a, b) => b.provGib - a.provGib)
}

export const ROWS_PER_SLIDE = 16

export function chunk<T>(items: T[], size = ROWS_PER_SLIDE): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out.length ? out : [[]]
}
