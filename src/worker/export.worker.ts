/// <reference lib="webworker" />
import '../privacy/fetchGuard' // workers have their own global scope
import { type ExportRequest, handleExport } from './handleExport'

self.onmessage = async (e: MessageEvent<ExportRequest>) => {
  try {
    const res = await handleExport(e.data)
    self.postMessage(res, res.kind === 'ok' ? [res.bytes] : [])
  } catch {
    self.postMessage({ kind: 'error', code: 'build_failed' })
  }
}
