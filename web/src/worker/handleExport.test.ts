import { describe, expect, it } from 'vitest'
import type { ExportModel } from '@/engines/export/model'
import { handleExport } from './handleExport'

// Stub builders ignore the model content; only name + date feed the filename.
const model = { projectName: 'Acme Corp', generatedAt: '2026-12-02T10:00:00Z' } as ExportModel

describe('handleExport', () => {
  it.each(['pptx', 'xlsx'] as const)('%s_returns_ok_with_bytes_and_filename', async (kind) => {
    const res = await handleExport({ kind, model, strings: {} })
    if (res.kind !== 'ok') throw new Error('expected ok')
    expect(res.bytes.byteLength).toBeGreaterThan(0)
    expect(res.filename).toMatch(new RegExp(`^storepredict-acme-corp-\\d{8}\\.${kind}$`))
  })

  it('throwing_builder_returns_build_failed_without_message', async () => {
    const boom = () => {
      throw new Error('secret VM name')
    }
    const res = await handleExport(
      { kind: 'xlsx', model, strings: {} },
      { pptx: async () => new ArrayBuffer(1), xlsx: boom },
    )
    expect(res).toEqual({ kind: 'error', code: 'build_failed' })
  })
})
