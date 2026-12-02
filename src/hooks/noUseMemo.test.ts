// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = resolve(__dirname, '..')
const files = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)],
  )

describe('useMemo discipline', () => {
  it('useSizingView_is_the_only_useMemo_in_src', () => {
    const hits = files(SRC)
      .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))
      .filter((f) => readFileSync(f, 'utf8').includes('useMemo'))
      .map((f) => f.slice(SRC.length + 1))
    expect(hits).toEqual(['hooks/useSizingView.ts'])
  })
})
