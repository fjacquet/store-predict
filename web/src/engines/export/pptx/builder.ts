import PptxGenJS from 'pptxgenjs-plus'
import type { ExportModel, ExportStrings } from '../model'

// Stub (Task 3 replaces the body): one blank slide.
export async function buildPptx(
  _model: ExportModel,
  _strings: ExportStrings,
): Promise<ArrayBuffer> {
  const pptx = new PptxGenJS()
  pptx.addSlide()
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}
