import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Chart } from './Chart'

describe('Chart', () => {
  it('renders_an_svg', () => {
    const { container } = render(
      <Chart
        option={{
          xAxis: { type: 'category', data: ['a'] },
          yAxis: {},
          series: [{ type: 'bar', data: [1] }],
        }}
        style={{ width: 300, height: 200 }}
      />,
    )
    expect(container.querySelector('svg')).not.toBeNull()
  })
})
