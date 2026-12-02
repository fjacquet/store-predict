import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { UNCLASSIFIED } from '@/engines/classify/classify'
import type { WorkloadGroup } from '@/engines/sizing/calculate'
import { WorkloadChart, workloadOption } from './WorkloadChart'

const g = (category: string, drr: number, requiredMib: number): WorkloadGroup => ({
  category,
  drr,
  vmCount: 1,
  provisionedMib: requiredMib * drr,
  inUseMib: 0,
  requiredMib,
})

describe('WorkloadChart', () => {
  it('option_has_required_tib_and_gold_unclassified_bar', () => {
    const opt = workloadOption(
      [g('Database', 5, 1048576), g(UNCLASSIFIED.category, 2.5, 2097152)],
      'en',
    )
    const data = (opt.series as { data: { value: number; itemStyle?: { color: string } }[] }[])[0]
      ?.data
    expect(data?.map((d) => d.value)).toEqual([1, 2])
    expect(data?.[0]?.itemStyle).toBeUndefined()
    expect(data?.[1]?.itemStyle?.color).toBe('#F9B935')
  })

  it('renders_svg', () => {
    const { container } = render(<WorkloadChart groups={[g('Database', 5, 1048576)]} />)
    expect(container.querySelector('svg')).not.toBeNull()
  })
})
