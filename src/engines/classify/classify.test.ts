import { describe, expect, it } from 'vitest'
import rulesJson from '@/data/rules.json'
import { classifyAll, classifyVm } from './classify'
import { compilePrefixes, loadRules, PrefixPatternError } from './rules'

const rules = loadRules(rulesJson)
const WIN = 'Microsoft Windows Server 2019'
const vm = (vmName: string, osName = '', vmDescription = '', vmFolder = '') => ({
  vmName,
  osName,
  vmDescription,
  vmFolder,
})
const run = (...a: Parameters<typeof vm>) => classifyVm(rules, vm(...a))

describe('classifyVm', () => {
  it('srv_prefix_stripped', () => {
    expect(run('SrvSAP02', WIN).ruleName).toBe('SAP Traditional')
  })
  it('adfs_is_not_a_file_server', () => {
    expect(run('ADFS-01', WIN).ruleName).toBe('Windows Server (OS fallback)')
    expect(run('DFS-01', WIN).ruleName).toBe('File General Purpose')
  })
  it('postgres_cluster_and_sql_bi_services', () => {
    expect(run('PGCLU01', 'Red Hat Enterprise Linux 9').ruleName).toBe('PostgreSQL')
    expect(run('APP-PATRONI-2').ruleName).toBe('PostgreSQL')
    expect(run('BI-SSIS01', WIN).ruleName).toBe('Microsoft SQL')
  })
  it('vmware_aria_appliance_by_description', () => {
    expect(run('OPS01', 'VMware Photon OS', 'VMware Aria Operations 8.18').ruleName).toBe(
      'vCenter / vSAN Witness (description)',
    )
  })
  it('sccm_by_name_or_description_not_iso_path', () => {
    const r = 'SCCM / MECM software distribution'
    expect(run('SRV-SCCM01', WIN).ruleName).toBe(r)
    expect(run('CM01', WIN, 'Serveur SCCM primaire').ruleName).toBe(r)
    expect(run('APP01', WIN, '[ds1] ISO/Windows/SCCM_LiteTouchPE_x64.iso').ruleName).toBe(
      'Windows Server (OS fallback)',
    )
  })
  it('word_boundary_db2', () => {
    expect(run('xDB2', '').provenance).toBe('unclassified')
    expect(run('DB2-01', '').ruleName).toBe('DB2')
  })
  it('description_fallback_only_when_opted_in', () => {
    // Rule with matchDescription=false must not fire on description; one with true must.
    const base = {
      category: 'C',
      subcategory: 'S',
      priority: 10,
      os: [],
      folder: [],
      matchMode: 'any' as const,
    }
    const mk = (matchDescription: boolean) => [
      { ...base, name: 'R', matchDescription, vmName: [/zzkey/i] },
      {
        ...base,
        name: 'default',
        category: 'D',
        subcategory: 'D',
        priority: 999,
        matchDescription: false,
        vmName: [/.*/],
      },
    ]
    expect(classifyVm(mk(false), vm('a', '', 'zzkey')).ruleName).toBe('default')
    expect(classifyVm(mk(true), vm('a', '', 'zzkey')).ruleName).toBe('R')
  })
  it('match_mode_all_requires_every_set', () => {
    const r = [
      {
        name: 'R',
        category: 'C',
        subcategory: 'S',
        priority: 10,
        vmName: [/abc/i],
        os: [/lin/i],
        folder: [],
        matchMode: 'all' as const,
        matchDescription: false,
      },
    ]
    expect(classifyVm(r, vm('abc', 'Linux')).ruleName).toBe('R')
    expect(classifyVm(r, vm('abc', 'Windows')).provenance).toBe('unclassified')
  })
  it('windows_server_without_signal_is_os_fallback', () => {
    const v = run('Foo', WIN)
    expect(v.provenance).toBe('os_fallback')
    expect(v.category).toBe('Virtual Machines')
  })
  it('no_os_no_name_is_unclassified', () => {
    expect(run('', '')).toMatchObject({
      provenance: 'unclassified',
      category: 'Unknown (Reducible)',
      ruleName: 'default',
    })
  })
  it('accented_name_word_boundary', () => {
    // Expected via Python: RuleRegistry(build_default_rules()).classify(name, '')
    expect(run('ÉcoleSQL01', WIN).ruleName).toBe('Microsoft SQL') // rule_match
    expect(run('SQL-Bâle', WIN).ruleName).toBe('Microsoft SQL') // rule_match
    // Python Unicode \b: É/é are word chars, so no boundary next to DB2 -> default.
    expect(run('ÉDB2', '').provenance).toBe('unclassified')
    expect(run('DB2é', '').provenance).toBe('unclassified')
    expect(run('DB2-Bâle', '').ruleName).toBe('DB2')
  })
  it('accented_inputs_match_python_unicode_semantics', () => {
    // Expected via Python: RuleRegistry(build_default_rules()).classify(name, '')
    for (const n of ['SÂP01', 'ORÂCLE01', 'BÀCKUP1', 'ÀRCHIVE', 'CÂRDIO', 'S4É1'])
      expect(run(n).provenance, 'default in Python').toBe('unclassified')
    for (const n of ['SAPé01', 'SAPÉRP']) expect(run(n).ruleName).toBe('SAP Traditional')
  })
  it('os_and_folder_paths', () => {
    // Python: classify('x','Rocky Linux') / ('x','Alma Linux') -> 'Linux (OS fallback)' os_fallback
    for (const os of ['Rocky Linux', 'Alma Linux']) {
      expect(run('x', os)).toMatchObject({
        ruleName: 'Linux (OS fallback)',
        provenance: 'os_fallback',
      })
    }
    // Python: classify('x','','','/DC/SAP Prod') -> 'SAP general (folder)'
    expect(run('x', '', '', '/DC/SAP Prod').ruleName).toBe('SAP general (folder)')
  })
})

describe('company prefixes', () => {
  it('invalid pattern throws once at compile, naming the index', () => {
    const f = () => compilePrefixes(['ok', '(unclosed'])
    expect(f).toThrow(PrefixPatternError)
    expect(f).toThrow(/index 1/)
  })
  it('prefix stripped in classifyAll', () => {
    const v = { ...vm('xDB2', ''), rowIndex: 3 } as Parameters<typeof classifyAll>[1][number]
    expect(classifyAll(rules, [v]).get(3)?.provenance).toBe('unclassified')
    expect(classifyAll(rules, [v], compilePrefixes(['^x'])).get(3)?.ruleName).toBe('DB2')
  })
})
