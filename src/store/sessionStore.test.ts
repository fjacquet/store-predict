import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_CONSTRAINTS } from '@/engines/layout/models'
import { parseSession, serializeSession } from '@/engines/session/sessionFile'
import type { VmRow } from '@/types'
import { useSessionStore } from './sessionStore'

const row = (rowIndex: number): VmRow => ({ rowIndex }) as VmRow
const s = () => useSessionStore.getState()

describe('sessionStore', () => {
  beforeEach(() => s().reset())

  it('load_rows_clears_overrides_and_scope', () => {
    s().loadRows([row(0)], ['a.xlsx'])
    s().setOverride(0, { confirmed: true })
    s().setScope({ datacenters: ['dc'], clusters: ['c'] })
    s().loadRows([row(0), row(1)], ['b.xlsx'])
    expect(s().overrides.size).toBe(0)
    expect(s().scope).toEqual({ datacenters: [], clusters: [] })
    expect(s().view).toBe('review')
    expect(s().rows).toHaveLength(2)
    expect(s().sourceNames).toEqual(['b.xlsx'])
  })

  it('load_rows_keeps_duplicate_count_restore_resets_it', () => {
    s().loadRows([row(0)], ['a.xlsx', 'b.xlsx'], 3)
    expect(s().duplicatesIgnored).toBe(3)
    const file = parseSession(
      serializeSession(
        {
          projectName: 'P',
          sourceNames: ['n.xlsx'],
          rows: [],
          overrides: [],
          settings: s().settings,
          scope: { datacenters: [], clusters: [] },
          layoutConstraints: DEFAULT_CONSTRAINTS,
        },
        new Date(),
      ),
    )
    s().restoreSession(file)
    expect(s().duplicatesIgnored).toBe(0)
  })

  it('apply_to_many_merges', () => {
    s().setOverride(1, { ignored: true })
    s().applyToMany([1, 2], { confirmed: true })
    expect(s().overrides.get(1)).toEqual({ ignored: true, confirmed: true })
    expect(s().overrides.get(2)).toEqual({ confirmed: true })
  })

  it('set_override_drr_undefined_removes', () => {
    s().setOverride(1, { drr: 3, confirmed: true })
    s().setOverride(1, { drr: undefined })
    expect(s().overrides.get(1)).toEqual({ confirmed: true })
    expect('drr' in (s().overrides.get(1) ?? {})).toBe(false)
  })

  it('set_settings_and_name_and_view', () => {
    s().setSettings({ unclassifiedDrr: 2 })
    s().setProjectName('P')
    s().setView('review')
    expect(s().settings.unclassifiedDrr).toBe(2)
    expect(s().projectName).toBe('P')
    expect(s().view).toBe('review')
  })
})

describe('sessionStore layoutConstraints', () => {
  beforeEach(() => s().reset())

  it('patch_keeps_loadRows_and_reset_restores_defaults', () => {
    expect(s().layoutConstraints).toEqual(DEFAULT_CONSTRAINTS)
    s().setLayoutConstraints({ maxVmsPerDs: 9 })
    s().loadRows([row(0)], ['a.xlsx'])
    expect(s().layoutConstraints.maxVmsPerDs).toBe(9)
    expect(s().layoutConstraints.iopsBudgetPerDs).toBe(DEFAULT_CONSTRAINTS.iopsBudgetPerDs)
    s().reset()
    expect(s().layoutConstraints).toEqual(DEFAULT_CONSTRAINTS)
  })
})

describe('sessionStore workload clearing', () => {
  beforeEach(() => s().reset())

  it('empty_workloads_removes_key_and_empty_override', () => {
    s().setOverride(0, { workloads: [] })
    expect(s().overrides.has(0)).toBe(false)
    s().applyToMany([1], { workloads: [{ category: 'a', subcategory: 'b' }], confirmed: true })
    s().applyToMany([1], { workloads: [] })
    expect(s().overrides.get(1)).toEqual({ confirmed: true })
  })
})
