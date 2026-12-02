/// <reference lib="webworker" />
import '../privacy/fetchGuard' // workers have their own global scope
import { handleParse, type ParseRequest } from './handleParse'

self.onmessage = (e: MessageEvent<ParseRequest>) => {
  if (e.data.kind === 'parse') self.postMessage(handleParse(e.data))
}
