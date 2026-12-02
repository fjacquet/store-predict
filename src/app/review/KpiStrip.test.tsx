import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { ReviewKpis } from '@/engines/sizing/review'
import i18n from '@/i18n'
import { KpiStrip } from './KpiStrip'

const MIB = 1024 * 1024
const kpis: ReviewKpis = {
  provisionedMib: 10 * MIB,
  requiredMib: 2.5 * MIB,
  effectiveDrr: 4,
  unclassifiedMib: 5 * MIB,
  unclassifiedRequiredMib: 2 * MIB,
  reviewedMib: 4.56 * MIB,
  reviewedPct: 45.6,
  vmCount: 12,
}

describe('KpiStrip', () => {
  afterEach(() => i18n.changeLanguage('en'))

  it('shows_formatted_values_en', async () => {
    await i18n.changeLanguage('en')
    render(<KpiStrip kpis={kpis} />)
    expect(screen.getByText('10.0 TiB')).toBeInTheDocument()
    expect(screen.getByText('12 VMs')).toBeInTheDocument()
    expect(screen.getByText('2.5 TiB')).toBeInTheDocument()
    expect(screen.getByText(/4\.0:1/)).toBeInTheDocument()
    expect(screen.getByText('5.0 TiB')).toBeInTheDocument() // unclassified provisioned
    expect(screen.getByText(/2\.5:1/)).toBeInTheDocument()
    expect(screen.getByText('46%')).toBeInTheDocument()
  })

  it('shows_formatted_values_fr', async () => {
    await i18n.changeLanguage('fr')
    render(<KpiStrip kpis={kpis} />)
    expect(screen.getByText(/^10,0\sTiB$/)).toBeInTheDocument()
    expect(screen.getByText(/4,0:1/)).toBeInTheDocument()
    expect(screen.getByText(/2,5:1/)).toBeInTheDocument()
  })

  it('progressbar_exposes_rounded_pct', () => {
    render(<KpiStrip kpis={kpis} />)
    const bar = screen.getByRole('progressbar')
    expect(bar).toHaveAttribute('aria-valuenow', '46')
    expect(bar).toHaveAttribute('aria-valuemin', '0')
    expect(bar).toHaveAttribute('aria-valuemax', '100')
  })

  it('unclassified_card_shows_ratio_used_not_the_setting', () => {
    render(
      <KpiStrip kpis={{ ...kpis, unclassifiedMib: 6 * MIB, unclassifiedRequiredMib: 3 * MIB }} />,
    )
    expect(screen.getByText(/2\.0:1/)).toBeInTheDocument()
  })

  it('unclassified_card_dash_when_nothing_unclassified', () => {
    render(<KpiStrip kpis={{ ...kpis, unclassifiedMib: 0, unclassifiedRequiredMib: 0 }} />)
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('reviewed_label_explains_semantics', () => {
    render(<KpiStrip kpis={kpis} />)
    expect(screen.getByText('Reviewed')).toHaveAttribute('title', expect.stringMatching(/ignored/i))
  })
})
