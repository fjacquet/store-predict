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
