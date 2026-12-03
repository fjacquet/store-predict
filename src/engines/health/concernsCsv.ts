import { fileStem } from '../session/sessionFile'
import { type HealthFinding, type HealthResult, NO_CLUSTER } from './healthChecks'

export type TFn = {
  (key: string): string
  (key: string, opts: Record<string, unknown>): string
}

// CWE-1236: spreadsheet apps evaluate cells starting with these as formulas.
const FORMULA_LEAD = /^[=+\-@\t\r]/

export const guardFormula = (v: string): string => (FORMULA_LEAD.test(v) ? `'${v}` : v)

export const safeCsvCell = (v: string): string => {
  const s = guardFormula(v)
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

/** Interpolation values for a finding's detail text (pct is of the checked, non-ignored VMs). */
export function detailParams(
  f: HealthFinding,
  r: HealthResult,
): { count: number; pct: number; budget: number } {
  return {
    count: f.affectedCount,
    pct: r.totalVmsChecked ? Math.round((f.affectedCount / r.totalVmsChecked) * 100) : 0,
    budget: r.iopsBudget,
  }
}

const COLUMNS = [
  'severity',
  'check',
  'title',
  'detail',
  'count',
  'cluster',
  'sample',
  'remediation',
]

/** UTF-8 BOM + CRLF, like Python's `generate_concerns_csv` (Excel-friendly). */
export function concernsCsv(result: HealthResult, t: TFn): string {
  const rows: string[][] = [COLUMNS.map((c) => t(`concerns:csv.${c}`))]
  for (const f of result.findings)
    rows.push([
      t(`concerns:severity.${f.severity}`),
      f.checkId,
      t(f.titleKey),
      t(f.detailKey, detailParams(f, result)),
      String(f.affectedCount),
      f.cluster === NO_CLUSTER ? t('concerns:no_cluster_label') : f.cluster,
      f.affectedVms.join('; '),
      t(f.remediationKey),
    ])
  return `\uFEFF${rows.map((r) => r.map(safeCsvCell).join(',')).join('\r\n')}\r\n`
}

export const concernsFileName = (project: string, date: Date): string =>
  `storepredict-concerns-${fileStem(project, date)}.csv`
