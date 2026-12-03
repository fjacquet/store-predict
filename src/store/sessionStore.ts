import { create } from 'zustand'
import type { View } from '@/app/view'
import { DRR_TABLE } from '@/data/reference'
import { DEFAULT_CONSTRAINTS, type PlacementConstraints } from '@/engines/layout/models'
import type { SessionFileV1 } from '@/engines/session/sessionFile'
import {
  defaultSettings,
  type SizingSettings,
  type VmOverride,
} from '@/engines/sizing/effectiveDrr'
import type { VmRow } from '@/types'

interface Scope {
  datacenters: string[]
  clusters: string[]
}

interface SessionState {
  view: View
  projectName: string
  sourceNames: string[]
  duplicatesIgnored: number // store-only, not in the session file
  rows: VmRow[] | null
  overrides: Map<number, VmOverride>
  settings: SizingSettings
  scope: Scope // empty array = all
  layoutConstraints: PlacementConstraints
  loadRows(rows: VmRow[], sourceNames: string[], duplicatesIgnored?: number): void
  setOverride(rowIndex: number, patch: Partial<VmOverride>): void
  applyToMany(rowIndexes: number[], patch: Partial<VmOverride>): void
  setSettings(patch: Partial<SizingSettings>): void
  setScope(scope: Scope): void
  setLayoutConstraints(patch: Partial<PlacementConstraints>): void
  setProjectName(name: string): void
  setView(v: View): void
  restoreSession(file: SessionFileV1): void
  reset(): void
}

const emptyScope = (): Scope => ({ datacenters: [], clusters: [] })
const initial = () => ({
  view: 'upload' as View,
  projectName: '',
  sourceNames: [] as string[],
  duplicatesIgnored: 0,
  rows: null as VmRow[] | null,
  overrides: new Map<number, VmOverride>(),
  settings: defaultSettings(DRR_TABLE),
  scope: emptyScope(),
  layoutConstraints: { ...DEFAULT_CONSTRAINTS },
})

// A patch with `drr: undefined` removes the key rather than storing undefined.
// An empty workload list also removes the key (no workloads = no manual classification).
const merge = (cur: VmOverride | undefined, patch: Partial<VmOverride>): VmOverride => {
  const next = { ...cur, ...patch }
  if (next.drr === undefined) delete next.drr
  if (!next.workloads?.length) delete next.workloads
  return next
}
const put = (m: Map<number, VmOverride>, i: number, patch: Partial<VmOverride>) => {
  const next = merge(m.get(i), patch)
  if (Object.keys(next).length) m.set(i, next)
  else m.delete(i)
}

export const useSessionStore = create<SessionState>()((set) => ({
  ...initial(),
  // P2-1: new rows replace everything derived from the old ones.
  loadRows: (rows, sourceNames, duplicatesIgnored = 0) =>
    set({
      rows,
      sourceNames,
      duplicatesIgnored,
      overrides: new Map(),
      scope: emptyScope(),
      view: 'review',
    }),
  setOverride: (i, patch) =>
    set((s) => {
      const overrides = new Map(s.overrides)
      put(overrides, i, patch)
      return { overrides }
    }),
  applyToMany: (idx, patch) =>
    set((s) => {
      const overrides = new Map(s.overrides)
      for (const i of idx) put(overrides, i, patch)
      return { overrides }
    }),
  setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  setScope: (scope) => set({ scope }),
  setLayoutConstraints: (patch) =>
    set((s) => ({ layoutConstraints: { ...s.layoutConstraints, ...patch } })),
  setProjectName: (projectName) => set({ projectName }),
  setView: (view) => set({ view }),
  // P2-1: one atomic set; the file was validated by parseSession beforehand.
  restoreSession: (f) =>
    set({
      rows: f.rows,
      sourceNames: f.sourceNames,
      duplicatesIgnored: 0,
      projectName: f.projectName,
      overrides: new Map(f.overrides),
      settings: f.settings,
      scope: f.scope,
      layoutConstraints: f.layoutConstraints,
      view: 'review',
    }),
  reset: () => set(initial()),
}))
