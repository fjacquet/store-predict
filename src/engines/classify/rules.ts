import { z } from 'zod'
import { pyToJsRegexSource } from './pyRegex'

const RuleSpecSchema = z.object({
  name: z.string(),
  category: z.string(),
  subcategory: z.string(),
  priority: z.number(),
  vmName: z.array(z.string()),
  os: z.array(z.string()),
  folder: z.array(z.string()),
  matchMode: z.enum(['any', 'all']),
  matchDescription: z.boolean(),
})

export type RuleSpec = z.infer<typeof RuleSpecSchema>
export interface CompiledRule extends Omit<RuleSpec, 'vmName' | 'os' | 'folder'> {
  vmName: RegExp[]
  os: RegExp[]
  folder: RegExp[]
}

// Sources are translated from Python `re` semantics (Unicode-aware) to the `u` flag.
const compile = (srcs: string[]) => srcs.map((s) => new RegExp(pyToJsRegexSource(s), 'iu'))

export function loadRules(json: unknown): CompiledRule[] {
  return z
    .array(RuleSpecSchema)
    .parse(json)
    .map((r) => ({ ...r, vmName: compile(r.vmName), os: compile(r.os), folder: compile(r.folder) }))
    .sort((a, b) => a.priority - b.priority)
}

export class PrefixPatternError extends Error {
  readonly index: number
  constructor(index: number) {
    super(`Invalid company prefix pattern at index ${index}`)
    this.name = 'PrefixPatternError'
    this.index = index
  }
}

/** Compile company-prefix patterns once; the error names the index only (pattern may be customer data). */
export function compilePrefixes(patterns: string[]): RegExp[] {
  return patterns.map((p, i) => {
    try {
      return new RegExp(pyToJsRegexSource(p), 'iu')
    } catch {
      throw new PrefixPatternError(i)
    }
  })
}
