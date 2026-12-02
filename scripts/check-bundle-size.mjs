#!/usr/bin/env node
// Post-build bundle gates (run `npm run build` first; not a prebuild hook).
//   1. Privacy/size: no initial (non-worker) JS chunk may contain SheetJS or
//      pptxgenjs-plus — they must live only in the parser/export worker chunks.
//      Markers verified against a real build: the export worker chunk holds
//      "PptxGenJS" (x3) and "pptxgenjs" (x8) strings; no main chunk has either.
//   2. The chunk carrying ECharts must stay <= 300 KiB gzipped (guards against
//      an un-tree-shaken `import * as echarts`). No-op until a chart is bundled.
// Worker chunks are detected by Vite's `*.worker-<hash>.js` naming.
// Exit 0 = clean, 1 = violation.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const ASSETS_DIR = 'dist/assets'
const MAX_ECHARTS_GZIP_BYTES = 307200 // 300 KiB

if (!existsSync(ASSETS_DIR)) {
  console.error('check-bundle-size: dist/assets/ not found; run `npm run build` first.')
  process.exit(1)
}

const isWorkerChunk = (file) => /\.worker-[^/]*\.js$/.test(file)
const initial = readdirSync(ASSETS_DIR)
  .filter((f) => f.endsWith('.js') && !isWorkerChunk(f))
  .map((file) => ({ file, text: readFileSync(join(ASSETS_DIR, file)).toString('latin1') }))

let exitCode = 0

for (const { file, text } of initial) {
  for (const marker of ['SheetJS', 'PptxGenJS', 'pptxgenjs']) {
    if (text.includes(marker)) {
      console.error(
        `BUNDLE VIOLATION: ${marker} found in initial chunk ${file} (must be worker-only).`,
      )
      exitCode = 1
    }
  }
}

const echarts = initial.filter(({ text }) => text.toLowerCase().includes('echarts'))
if (echarts.length === 0) console.log('check-bundle-size: no echarts chunk yet, nothing to gate')
for (const { file, text } of echarts) {
  const gz = gzipSync(Buffer.from(text, 'latin1')).length
  if (gz > MAX_ECHARTS_GZIP_BYTES) {
    console.error(`BUNDLE VIOLATION: ${file} is ${gz} bytes gz (> ${MAX_ECHARTS_GZIP_BYTES}).`)
    exitCode = 1
  } else console.log(`check-bundle-size: ${file} = ${gz} bytes gz OK`)
}

if (exitCode === 0) console.log('check-bundle-size: OK')
process.exit(exitCode)
