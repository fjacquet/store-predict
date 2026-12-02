import { create } from 'zustand'
import type { View } from '@/app/view'
import { DRR_TABLE } from '@/data/reference'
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
  rows: VmRow[] | null
  overrides: Map<number, VmOverride>
  settings: SizingSettings
  scope: Scope // empty array = all
  loadRows(rows: VmRow[], sourceNames: string[]): void
  setOverride(rowIndex: number, patch: Partial<VmOverride>): void
  applyToMany(rowIndexes: number[], patch: Partial<VmOverride>): void
  setSettings(patch: Partial<SizingSettings>): void
  setScope(scope: Scope): void
  setProjectName(name: string): void
  setView(v: View): void
  reset(): void
}

const emptyScope = (): Scope => ({ datacenters: [], clusters: [] })
const initial = () => ({
  view: 'upload' as View,
  projectName: '',
  sourceNames: [] as string[],
  rows: null as VmRow[] | null,
  overrides: new Map<number, VmOverride>(),
  settings: defaultSettings(DRR_TABLE),
  scope: emptyScope(),
})

// A patch with `drr: undefined` removes the key rather than storing undefined.
const merge = (cur: VmOverride | undefined, patch: Partial<VmOverride>): VmOverride => {
  const next = { ...cur, ...patch }
  if (next.drr === undefined) delete next.drr
  return next
}

export const useSessionStore = create<SessionState>()((set) => ({
  ...initial(),
  // P2-1: new rows replace everything derived from the old ones.
  loadRows: (rows, sourceNames) =>
    set({ rows, sourceNames, overrides: new Map(), scope: emptyScope(), view: 'review' }),
  setOverride: (i, patch) =>
    set((s) => ({ overrides: new Map(s.overrides).set(i, merge(s.overrides.get(i), patch)) })),
  applyToMany: (idx, patch) =>
    set((s) => {
      const overrides = new Map(s.overrides)
      for (const i of idx) overrides.set(i, merge(overrides.get(i), patch))
      return { overrides }
    }),
  setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  setScope: (scope) => set({ scope }),
  setProjectName: (projectName) => set({ projectName }),
  setView: (view) => set({ view }),
  reset: () => set(initial()),
}))
