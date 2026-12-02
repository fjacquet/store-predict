import { type CompiledRule, loadRules } from '@/engines/classify/rules'
import { type DrrTable, parseDrrCsv } from '@/engines/sizing/drrTable'
import drrCsv from './DRR.csv?raw'
import rulesJson from './rules.json'

export const RULES: CompiledRule[] = loadRules(rulesJson)
export const DRR_TABLE: DrrTable = parseDrrCsv(drrCsv)
