import { z } from 'zod'
import type { VmRow } from '@/types'
import {
  DEFAULT_CONSTRAINTS,
  type PlacementConstraints,
  validateConstraints,
} from '../layout/models'
import type { SizingSettings, VmOverride } from '../sizing/effectiveDrr'

export const SESSION_SCHEMA_VERSION = 1

export interface SessionFileV1 {
  app: 'store-predict'
  schemaVersion: 1
  savedAt: string
  projectName: string
  sourceNames: string[]
  rows: VmRow[]
  overrides: [number, VmOverride][]
  settings: SizingSettings
  scope: { datacenters: string[]; clusters: string[] }
  layoutConstraints: PlacementConstraints
}

export type SessionErrorCode =
  | 'invalid_json'
  | 'not_store_predict'
  | 'unsupported_version'
  | 'invalid_content'

export class SessionFileError extends Error {
  readonly code: SessionErrorCode
  constructor(code: SessionErrorCode) {
    super(code)
    this.code = code
    this.name = 'SessionFileError'
  }
}

const num = z.number().finite()
const perf = num.nullable()
const ratio = num.gt(0).max(100)
const str = z.string()

const rowSchema = z.object({
  rowIndex: z.number().int().min(0),
  vmName: str,
  osName: str,
  numCpus: num,
  memoryMib: num,
  provisionedMib: num,
  inUseMib: num,
  datacenter: str,
  cluster: str,
  isTemplate: z.boolean(),
  isPoweredOn: z.boolean(),
  sourceFormat: z.enum(['rvtools', 'liveoptics_xlsx', 'liveoptics_csv', 'merged']),
  vmDescription: str,
  vmFolder: str,
  hwVersion: num,
  toolsStatus: str,
  peakIops: perf,
  avgIops: perf,
  peakThroughputMbs: perf,
  avgThroughputMbs: perf,
  peakLatencyMs: perf,
  avgReadLatencyMs: perf,
  avgWriteLatencyMs: perf,
  iops8kEquivalent: perf,
})

const overrideSchema = z.object({
  workloads: z.array(z.object({ category: str, subcategory: str })).optional(),
  drr: ratio.optional(),
  ignored: z.boolean().optional(),
  confirmed: z.boolean().optional(),
})

// Non-strict on purpose: unknown fields are stripped, not rejected.
const contentSchema = z
  .object({
    savedAt: str,
    projectName: str,
    sourceNames: z.array(str),
    rows: z.array(rowSchema),
    overrides: z.array(z.tuple([z.number().int(), overrideSchema])),
    settings: z.object({
      storageModel: z.enum(['powerstore', 'powerflex', 'powervault']),
      unclassifiedDrr: ratio,
    }),
    scope: z.object({ datacenters: z.array(str), clusters: z.array(str) }),
    // Optional: sessions saved before Plan 3 have none. Ranges are checked by validateConstraints.
    layoutConstraints: z
      .object({
        maxDsCapacityMib: num,
        maxVmsPerDs: num,
        iopsBudgetPerDs: num,
        snapshotReservePct: num,
        growthMarginPct: num,
      })
      .optional(),
  })
  // Parser invariant: rowIndex === position; overrides unique and pointing at a real row.
  .refine(
    (f) =>
      f.rows.every((r, i) => r.rowIndex === i) &&
      new Set(f.overrides.map(([i]) => i)).size === f.overrides.length &&
      f.overrides.every(([i]) => i >= 0 && i < f.rows.length),
  )

export function serializeSession(
  s: Omit<SessionFileV1, 'app' | 'schemaVersion' | 'savedAt'>,
  now: Date,
): string {
  const file: SessionFileV1 = {
    app: 'store-predict',
    schemaVersion: SESSION_SCHEMA_VERSION,
    savedAt: now.toISOString(),
    ...s,
  }
  return JSON.stringify(file)
}

export function parseSession(text: string): SessionFileV1 {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new SessionFileError('invalid_json')
  }
  const head = raw as { app?: unknown; schemaVersion?: unknown } | null
  if (typeof head !== 'object' || head === null || head.app !== 'store-predict')
    throw new SessionFileError('not_store_predict')
  if (head.schemaVersion !== SESSION_SCHEMA_VERSION)
    throw new SessionFileError('unsupported_version')
  const r = contentSchema.safeParse(raw)
  if (!r.success) throw new SessionFileError('invalid_content')
  const lc = r.data.layoutConstraints ?? DEFAULT_CONSTRAINTS
  if (!validateConstraints(lc)) throw new SessionFileError('invalid_content')
  return {
    app: 'store-predict',
    schemaVersion: 1,
    ...r.data,
    layoutConstraints: lc,
  } as SessionFileV1
}

/** `<project-slug>-<YYYYMMDD>`: shared stem of every exported file name. */
export function fileStem(project: string, date: Date): string {
  const slug =
    project
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'session'
  const p = (n: number) => String(n).padStart(2, '0')
  return `${slug}-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}`
}

export function sessionFileName(project: string, date: Date): string {
  return `storepredict-${fileStem(project, date)}.json`
}
