import type { VmRow } from '@/types'
import type { CompiledRule } from './rules'

export type Provenance = 'rule' | 'os_fallback' | 'unclassified'
export interface Verdict {
  category: string
  subcategory: string
  ruleName: string
  provenance: Provenance
}
export const UNCLASSIFIED = {
  category: 'Unknown (Reducible)',
  subcategory: 'Unknown (Reducible)',
} as const

const ROLE_PREFIX = /^(?:SRV|PC)[-_.]?/i

const any = (res: RegExp[], s: string) => res.some((r) => r.test(s))

function matches(r: CompiledRule, name: string, os: string, folder: string, desc: string): boolean {
  let vm = any(r.vmName, name)
  if (!vm && desc && r.vmName.length && r.matchDescription) vm = any(r.vmName, desc)
  const defined: boolean[] = []
  if (r.vmName.length) defined.push(vm)
  if (r.os.length) defined.push(any(r.os, os))
  if (r.folder.length) defined.push(any(r.folder, folder))
  if (!defined.length) return false
  return r.matchMode === 'all' ? defined.every(Boolean) : defined.some(Boolean)
}

function verdict(r: CompiledRule): Verdict {
  if (r.priority < 900)
    return {
      category: r.category,
      subcategory: r.subcategory,
      ruleName: r.name,
      provenance: 'rule',
    }
  if (r.priority <= 998)
    return {
      category: r.category,
      subcategory: r.subcategory,
      ruleName: r.name,
      provenance: 'os_fallback',
    }
  return { ...UNCLASSIFIED, ruleName: r.name, provenance: 'unclassified' }
}

// Rules must be sorted by priority (loadRules does this).
export function classifyVm(
  rules: CompiledRule[],
  vm: Pick<VmRow, 'vmName' | 'osName' | 'vmDescription' | 'vmFolder'>,
  companyPrefixes: RegExp[] = [],
): Verdict {
  let name = vm.vmName
  for (const p of companyPrefixes) {
    const s = name.replace(p, '')
    if (s !== name) {
      name = s
      break
    }
  }
  name = name.replace(ROLE_PREFIX, '')
  const os = vm.osName
  const folder = vm.vmFolder
  const desc = vm.vmDescription

  // Pass 1: direct signals only; with a description, skip priority >= 900 so pass 2 can win.
  for (const r of rules) {
    if (desc && r.priority >= 900) continue
    if (matches(r, name, os, folder, '')) return verdict(r)
  }
  if (desc) for (const r of rules) if (matches(r, name, os, folder, desc)) return verdict(r)
  return { ...UNCLASSIFIED, ruleName: 'default', provenance: 'unclassified' }
}

/** Verdicts keyed by VmRow.rowIndex, so callers can sort/filter VMs without losing the pairing. */
export function classifyAll(
  rules: CompiledRule[],
  vms: VmRow[],
  companyPrefixes: RegExp[] = [],
): Map<number, Verdict> {
  return new Map(vms.map((v) => [v.rowIndex, classifyVm(rules, v, companyPrefixes)]))
}
