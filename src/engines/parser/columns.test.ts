import { describe, expect, it } from 'vitest'
import { REQUIRED_RVTOOLS_COLUMNS, RVTOOLS_ALIASES, resolveColumns } from './columns'
import { IngestionError } from './errors'

describe('resolveColumns', () => {
  it('trims headers and resolves aliases', () => {
    const m = resolveColumns(
      [' VM ', 'Provisioned MB', 'In Use MiB', 'OS according to the VMware Tools'],
      RVTOOLS_ALIASES,
      REQUIRED_RVTOOLS_COLUMNS,
    )
    expect(m.vm_name).toBe('VM')
    expect(m.provisioned_mib).toBe('Provisioned MB')
    expect(m.num_cpus).toBeNull()
  })

  it('throws on missing required columns', () => {
    expect(() => resolveColumns(['VM'], RVTOOLS_ALIASES, REQUIRED_RVTOOLS_COLUMNS)).toThrow(
      IngestionError,
    )
    expect(() => resolveColumns(['VM'], RVTOOLS_ALIASES, REQUIRED_RVTOOLS_COLUMNS)).toThrow(
      /Missing required columns/,
    )
  })
})
