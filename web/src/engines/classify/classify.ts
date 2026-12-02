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

// Python \b/\w are Unicode-aware, JS (no `u`) is ASCII-only. All rules are ASCII, so folding
// non-ASCII letters/digits to a word char reproduces Python's boundaries exactly.
// shortcut: Unicode \d/\s variants are not folded; revisit if rules ever use them on non-ASCII input.
const fold = (s: string) => s.replace(/[\u0080-￿]/g, (c) => (/[\p{L}\p{N}_]/u.test(c) ? 'a' : c))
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
  companyPrefixes: string[] = [],
): Verdict {
  let name = vm.vmName
  for (const p of companyPrefixes) {
    const s = name.replace(new RegExp(p, 'i'), '')
    if (s !== name) {
      name = s
      break
    }
  }
  name = fold(name.replace(ROLE_PREFIX, ''))
  const os = fold(vm.osName)
  const folder = fold(vm.vmFolder)
  const desc = fold(vm.vmDescription)

  // Pass 1: direct signals only; with a description, skip priority >= 900 so pass 2 can win.
  for (const r of rules) {
    if (desc && r.priority >= 900) continue
    if (matches(r, name, os, folder, '')) return verdict(r)
  }
  if (desc) for (const r of rules) if (matches(r, name, os, folder, desc)) return verdict(r)
  return { ...UNCLASSIFIED, ruleName: 'default', provenance: 'unclassified' }
}

export function classifyAll(rules: CompiledRule[], vms: VmRow[]): Verdict[] {
  return vms.map((v) => classifyVm(rules, v))
}
