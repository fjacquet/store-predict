import { describe, expect, it } from 'vitest'
import type { VmRow } from '@/types'
import { DEFAULT_CONSTRAINTS } from '../layout/models'
import {
  parseSession,
  SessionFileError,
  type SessionFileV1,
  serializeSession,
  sessionFileName,
} from './sessionFile'

const row = (i: number, extra: Partial<VmRow> = {}): VmRow => ({
  rowIndex: i,
  vmName: `vm${i}`,
  osName: 'Linux',
  numCpus: 2,
  memoryMib: 4096,
  provisionedMib: 100,
  inUseMib: 50,
  datacenter: 'DC',
  cluster: 'CL',
  isTemplate: false,
  isPoweredOn: true,
  sourceFormat: 'rvtools',
  vmDescription: '',
  vmFolder: '',
  hwVersion: 13,
  toolsStatus: 'ok',
  peakIops: null,
  avgIops: 1.5,
  peakThroughputMbs: null,
  avgThroughputMbs: null,
  peakLatencyMs: null,
  avgReadLatencyMs: null,
  avgWriteLatencyMs: null,
  iops8kEquivalent: null,
  ...extra,
})
const base = () => ({
  projectName: 'Acme',
  sourceNames: ['a.xlsx'],
  rows: [row(0), row(1), row(2)],
  overrides: [
    [0, { workloads: [{ category: 'Database', subcategory: 'DB2' }], confirmed: true }],
    [1, { drr: 3, ignored: true }],
  ] as SessionFileV1['overrides'],
  settings: { storageModel: 'powerflex' as const, unclassifiedDrr: 2.5 },
  scope: { datacenters: ['DC'], clusters: [] },
  layoutConstraints: { ...DEFAULT_CONSTRAINTS, maxVmsPerDs: 10 },
})
const file = (): SessionFileV1 => JSON.parse(serializeSession(base(), new Date('2026-12-02')))
// biome-ignore lint/suspicious/noExplicitAny: test mutation of arbitrary JSON
type J = Record<string, any>
const code = (text: string) => {
  try {
    parseSession(text)
  } catch (e) {
    return e instanceof SessionFileError ? e.code : 'other'
  }
  return 'none'
}
const withFile = (mut: (f: J) => void) => {
  const f = file() as unknown as J
  mut(f)
  return JSON.stringify(f)
}

describe('sessionFile', () => {
  it('round_trips', () => {
    const out = parseSession(serializeSession(base(), new Date('2026-12-02T10:00:00Z')))
    expect(out).toMatchObject({ app: 'store-predict', schemaVersion: 1, ...base() })
    expect(out.savedAt).toBe('2026-12-02T10:00:00.000Z')
  })
  it('layout_constraints_absent_restores_defaults', () => {
    const text = withFile((f) => {
      delete f.layoutConstraints
    })
    expect(parseSession(text).layoutConstraints).toEqual(DEFAULT_CONSTRAINTS)
  })
  it('layout_constraints_invalid_is_invalid_content', () => {
    expect(
      code(
        withFile((f) => {
          f.layoutConstraints.maxVmsPerDs = 0
        }),
      ),
    ).toBe('invalid_content')
  })
  it('invalid_json', () => expect(code('{nope')).toBe('invalid_json'))
  it('not_store_predict', () => {
    expect(code('{"app":"vatlas"}')).toBe('not_store_predict')
    expect(code('[]')).toBe('not_store_predict')
  })
  it('unsupported_version', () =>
    expect(code(withFile((f) => (f.schemaVersion = 2)))).toBe('unsupported_version'))
  it.each([
    ['override_row_missing', (f: J) => f.overrides.push([99, { confirmed: true }])],
    ['negative_drr', (f: J) => (f.overrides[1][1].drr = -1)],
    ['drr_over_100', (f: J) => (f.overrides[1][1].drr = 101)],
    ['missing_vmName', (f: J) => delete f.rows[0].vmName],
    ['duplicate_rowIndex', (f: J) => (f.rows[1].rowIndex = 0)],
    ['rowIndex_gap', (f: J) => (f.rows[2].rowIndex = 5)],
    ['duplicate_override_key', (f: J) => f.overrides.push([0, { confirmed: false }])],
    ['bad_perf_field', (f: J) => (f.rows[0].avgIops = 'x')],
    ['bad_sourceFormat', (f: J) => (f.rows[0].sourceFormat = 'csv')],
    ['bad_model', (f: J) => (f.settings.storageModel = 'x')],
    ['bad_unclassified', (f: J) => (f.settings.unclassifiedDrr = 0)],
    ['bad_workload', (f: J) => (f.overrides[0][1].workloads = [{ category: 1 }])],
  ])('invalid_content_%s', (_n, mut) => expect(code(withFile(mut))).toBe('invalid_content'))

  it('sessionFileName', () => {
    const d = new Date(2026, 11, 2)
    expect(sessionFileName('Acme', d)).toBe('storepredict-acme-20261202.json')
    expect(sessionFileName('  My / Proj! ', d)).toBe('storepredict-my-proj-20261202.json')
    expect(sessionFileName('', d)).toBe('storepredict-session-20261202.json')
  })
})
