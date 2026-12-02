/// <reference lib="webworker" />
import '../privacy/fetchGuard' // workers have their own global scope
import { type ExportRequest, handleExport } from './handleExport'

self.onmessage = async (e: MessageEvent<ExportRequest>) => {
  const res = await handleExport(e.data)
  self.postMessage(res, res.kind === 'ok' ? [res.bytes] : [])
}
