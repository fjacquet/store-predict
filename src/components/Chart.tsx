import { BarChart } from 'echarts/charts'
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components'
import * as echarts from 'echarts/core'
import { SVGRenderer } from 'echarts/renderers'
import type { EChartsOption } from 'echarts/types/dist/shared'
import ReactEChartsCore from 'echarts-for-react/lib/core'
import type { CSSProperties } from 'react'
import { memo } from 'react'
import { useTheme } from '@/hooks/useTheme'
import { MIDNIGHT_EXECUTIVE_DARK, MIDNIGHT_EXECUTIVE_LIGHT } from '@/theme/echartsTheme'

// Tree-shaken registry: never import the top-level `echarts` barrel (bundle gate: <=300 KB gz).
// SVG renderer only; the canvas renderer is deliberately never imported.
echarts.use([BarChart, GridComponent, TooltipComponent, LegendComponent, SVGRenderer])
echarts.registerTheme('midnight-executive', MIDNIGHT_EXECUTIVE_LIGHT)
echarts.registerTheme('midnight-executive-dark', MIDNIGHT_EXECUTIVE_DARK)

export interface ChartProps {
  option: EChartsOption
  style?: CSSProperties
  className?: string
  ariaLabel?: string
}

function ChartImpl({ option, style, className, ariaLabel }: ChartProps) {
  const { resolved } = useTheme()
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      lazyUpdate
      opts={{ renderer: 'svg' }}
      theme={resolved === 'dark' ? 'midnight-executive-dark' : 'midnight-executive'}
      className={className}
      style={style ?? { minHeight: 320 }}
      aria-label={ariaLabel}
    />
  )
}

export const Chart = memo(ChartImpl)
