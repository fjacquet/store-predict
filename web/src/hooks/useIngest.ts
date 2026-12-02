import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSessionStore } from '@/store/sessionStore'
import type { ParseRequest, ParseResponse } from '@/worker/handleParse'

export const MAX_FILE_BYTES = 100 * 1024 * 1024 // P2-2

function parseInWorker(files: ParseRequest['files']): Promise<ParseResponse> {
  const worker = new Worker(new URL('../worker/parser.worker.ts', import.meta.url), {
    type: 'module',
  })
  return new Promise((resolve) => {
    worker.onmessage = (e: MessageEvent<ParseResponse>) => {
      worker.terminate()
      resolve(e.data)
    }
    worker.onerror = () => {
      worker.terminate()
      resolve({ kind: 'error', message: 'Could not read the file.' })
    }
    const req: ParseRequest = { kind: 'parse', files }
    worker.postMessage(
      req,
      files.map((f) => f.bytes),
    )
  })
}

export function useIngest() {
  const { t } = useTranslation('upload')
  const loadRows = useSessionStore((s) => s.loadRows)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function ingestFiles(files: File[]): Promise<void> {
    setError(null)
    if (files.some((f) => f.name.toLowerCase().endsWith('.json'))) {
      setError(t('unsupported')) // session restore arrives with parseSession
      return
    }
    if (files.length > 2) {
      setError(t('too_many_files'))
      return
    }
    if (files.some((f) => f.size > MAX_FILE_BYTES)) {
      setError(t('file_too_large', { limit: MAX_FILE_BYTES / 1024 / 1024 }))
      return
    }
    setBusy(true)
    try {
      const payload = await Promise.all(
        files.map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer() })),
      )
      const res = await parseInWorker(payload)
      if (res.kind === 'ok')
        loadRows(
          res.rows,
          files.map((f) => f.name),
        )
      else setError(res.message)
    } catch {
      setError(t('read_failed'))
    } finally {
      setBusy(false)
    }
  }

  return { ingestFiles, busy, error }
}
