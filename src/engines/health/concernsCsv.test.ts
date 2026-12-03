import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { concernsCsv, concernsFileName, safeCsvCell } from './concernsCsv'
import type { HealthFinding, HealthResult } from './healthChecks'

const CHECK_IDS = [
  'data_quality.missing_os',
  'data_quality.zero_provisioned',
  'data_quality.missing_cpu',
  'data_quality.missing_ram',
  'data_quality.high_powered_off_ratio',
  'sizing_risk.high_unknown_ratio',
  'sizing_risk.large_unknown_vms',
  'sizing_risk.iops_budget_exceeded',
  'best_practice.no_cluster',
  'best_practice.very_old_hw_version',
  'best_practice.old_hw_version',
  'best_practice.small_cluster_ha',
  'best_practice.tools_not_installed',
  'best_practice.tools_not_running',
]

const finding = (checkId: string, o: Partial<HealthFinding> = {}): HealthFinding => {
  const n = checkId.split('.')[1]
  return {
    checkId,
    severity: 'warning',
    titleKey: `concerns:health.${n}.title`,
    detailKey: `concerns:health.${n}.detail`,
    affectedCount: 3,
    affectedVms: ['a', 'b'],
    cluster: '',
    remediationKey: `concerns:remediation.${n}`,
    ...o,
  }
}
const result = (findings: HealthFinding[]): HealthResult => ({
  findings,
  totalVmsChecked: 10,
  hasData: true,
  iopsBudget: 100_000,
})

describe('safeCsvCell', () => {
  it('prefixes_formula_leads_and_quotes_rfc4180', () => {
    expect(safeCsvCell('=SUM(1)')).toBe("'=SUM(1)")
    expect(safeCsvCell('+1')).toBe("'+1")
    expect(safeCsvCell('-1')).toBe("'-1")
    expect(safeCsvCell('@x')).toBe("'@x")
    expect(safeCsvCell('\tx')).toBe("'\tx")
    expect(safeCsvCell('a,b')).toBe('"a,b"')
    expect(safeCsvCell('say "hi"')).toBe('"say ""hi"""')
    expect(safeCsvCell('plain')).toBe('plain')
  })
})

describe('concernsCsv', () => {
  it('neutralises_formula_in_cluster_and_vm_names', async () => {
    await i18n.changeLanguage('en')
    const csv = concernsCsv(
      result([finding('best_practice.no_cluster', { cluster: '=cmd', affectedVms: ['=x', 'b'] })]),
      i18n.t,
    )
    expect(csv).toContain("'=cmd")
    expect(csv).toContain(",'=x; b,")
  })

  it('quotes_embedded_newlines_and_neutralises_then_quotes_formula_with_comma', async () => {
    await i18n.changeLanguage('en')
    const csv = concernsCsv(
      result([finding('best_practice.no_cluster', { cluster: 'a\nb', affectedVms: ['=a,b'] })]),
      i18n.t,
    )
    expect(csv).toContain('"a\nb"')
    expect(csv).toContain('"\'=a,b"')
  })

  it('full_row_matches', async () => {
    await i18n.changeLanguage('en')
    const csv = concernsCsv(result([finding('best_practice.no_cluster')]), i18n.t)
    const row = csv.split('\r\n')[1]
    expect(row).toBe(
      `Warning,best_practice.no_cluster,${i18n.t('concerns:health.no_cluster.title')},${i18n.t('concerns:health.no_cluster.detail', { count: 3 })},3,,a; b,${i18n.t('concerns:remediation.no_cluster')}`,
    )
  })

  it('header_is_localized', async () => {
    await i18n.changeLanguage('fr')
    const csv = concernsCsv(result([]), i18n.t)
    expect(csv.startsWith('\uFEFFGravité,Contrôle,Titre,')).toBe(true)
    await i18n.changeLanguage('en')
  })

  it('every_check_id_has_title_detail_remediation_in_all_locales', async () => {
    for (const lng of ['en', 'fr', 'de', 'it']) {
      await i18n.changeLanguage(lng)
      for (const id of CHECK_IDS) {
        const f = finding(id)
        for (const k of [f.titleKey, f.detailKey, f.remediationKey])
          expect(i18n.exists(k), `${lng} ${k}`).toBe(true)
      }
    }
    await i18n.changeLanguage('en')
  })

  it('file_name_uses_slug_and_date', () => {
    expect(concernsFileName('Acme Corp!', new Date(2026, 11, 2))).toBe(
      'storepredict-concerns-acme-corp-20261202.csv',
    )
  })
})
