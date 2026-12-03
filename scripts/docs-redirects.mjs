#!/usr/bin/env node
// Old MkDocs URLs (/store-predict/<page>/) now live under /store-predict/docs/<page>/.
// Writes script-free meta-refresh stubs for them into the Pages artifact, never
// shadowing an app file.
// Usage: node scripts/docs-redirects.mjs <mkdocs-site-dir> <out-dir>
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

const BASE = '/store-predict/docs'
const FIXED_RESERVED = [
  'index.html',
  'assets',
  'docs',
  'theme-init.js',
  'apple-touch-icon.png',
  'logo.svg',
  '404.html',
]

const isReserved = (name, reserved) => reserved.has(name) || name.startsWith('favicon')

const stub = (page) => {
  const url = `${BASE}/${page}/`
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=${url}"><link rel="canonical" href="${url}"><a href="${url}">${url}</a>\n`
}

/** Maps `<page>/index.html` to its redirect stub; pages whose top-level segment is reserved are skipped. */
export function redirectStubs(pages, reserved) {
  const stubs = new Map()
  for (const raw of pages) {
    const page = raw.replace(/(^|\/)index$/, '') // `adr/index` is the page `adr`
    if (!page || !/^[\w./-]+$/.test(page) || isReserved(page.split('/')[0], reserved)) continue
    stubs.set(`${page}/index.html`, stub(page))
  }
  return stubs
}

function* walkPages(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) yield* walkPages(join(dir, entry.name))
    else if (entry.name === 'index.html') yield dir
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [, outDir] = process.argv.slice(2)
  if (!outDir) {
    console.error('usage: docs-redirects.mjs <mkdocs-site-dir> <out-dir>')
    process.exit(1)
  }
  const docsDir = join(outDir, 'docs')
  const reserved = new Set([...FIXED_RESERVED, ...readdirSync(outDir)])
  const pages = [...walkPages(docsDir)].map((d) => relative(docsDir, d)).filter(Boolean)
  const stubs = redirectStubs(pages, reserved)
  for (const [path, html] of stubs) {
    mkdirSync(dirname(join(outDir, path)), { recursive: true })
    writeFileSync(join(outDir, path), html)
  }
  console.log(`docs-redirects: wrote ${stubs.size} stubs`)
}
