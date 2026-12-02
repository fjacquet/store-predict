import PptxGenJS from 'pptxgenjs-plus'
import type { ExportModel, ExportStrings } from '../model'
import type { Ctx } from './primitives'
import { breakdownSlide } from './slides/breakdown'
import { chartsSlide } from './slides/charts'
import { drrStorySlide } from './slides/drrStory'
import { execSummarySlide } from './slides/execSummary'
import { findingsSlide } from './slides/findings'
import { layoutStrategiesSlide } from './slides/layoutStrategies'
import { recommendationSlide } from './slides/recommendation'
import { titleSlide } from './slides/title'
import { workloadMixSlide } from './slides/workloadMix'

type SlideFn = (c: Ctx, page: number) => unknown
// Order and conditions follow services/pptx_report.generate_report_pptx.
export async function buildPptx(model: ExportModel, strings: ExportStrings): Promise<ArrayBuffer> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  const c: Ctx = { pptx, model, t: (k) => strings[k] ?? k }
  const plan: (SlideFn | false)[] = [
    titleSlide,
    execSummarySlide,
    drrStorySlide,
    workloadMixSlide,
    recommendationSlide,
    breakdownSlide,
    model.kpis.vmCount > 0 && layoutStrategiesSlide,
    model.health.findings.length > 0 && findingsSlide,
    chartsSlide,
  ]
  let page = 0
  for (const f of plan) {
    if (!f) continue
    const n = f(c, page + 1)
    page += typeof n === 'number' ? n : 1
  }
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}
