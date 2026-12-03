import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { parseSession, SessionFileError } from '@/engines/session/sessionFile'
import { useSessionStore } from '@/store/sessionStore'
import type { ParseRequest, ParseResponse } from '@/worker/handleParse'

const ACCEPT_RE = /\.(xlsx|csv|zip|json)$/i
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
    const fail = () => {
      worker.terminate()
      resolve({ kind: 'error', code: 'read_failed' })
    }
    worker.onerror = fail
    worker.onmessageerror = fail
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
  const restoreSession = useSessionStore((s) => s.restoreSession)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<File[] | null>(null)

  async function ingestFiles(files: File[], confirmed = false): Promise<void> {
    setError(null)
    if (files.some((f) => !ACCEPT_RE.test(f.name))) {
      setError(t('unsupported_type'))
      return
    }
    const isSession = files.some((f) => f.name.toLowerCase().endsWith('.json'))
    if (isSession && files.length > 1) {
      setError(t('session.single_file'))
      return
    }
    if (files.length > 5) {
      setError(t('too_many_files'))
      return
    }
    if (files.some((f) => f.size > MAX_FILE_BYTES)) {
      setError(t('file_too_large', { limit: MAX_FILE_BYTES / 1024 / 1024 }))
      return
    }
    // Review edits would be discarded: ask first (the dialog re-enters with confirmed = true).
    if (!confirmed && useSessionStore.getState().overrides.size > 0) {
      setPending(files)
      return
    }
    setBusy(true)
    try {
      if (isSession) {
        // parseSession throws before the store is touched, so a bad file leaves state as-is.
        restoreSession(parseSession(await (files[0] as File).text()))
        return
      }
      const payload = await Promise.all(
        files.map(async (f) => ({ name: f.name, bytes: await f.arrayBuffer() })),
      )
      const res = await parseInWorker(payload)
      if (res.kind === 'ok')
        loadRows(
          res.rows,
          files.map((f) => f.name),
          res.duplicatesIgnored,
        )
      else
        setError(
          res.code === 'read_failed' ? t('read_failed') : t(`ingest.${res.code}`, res.params),
        )
    } catch (e) {
      setError(e instanceof SessionFileError ? t(`session.${e.code}`) : t('read_failed'))
    } finally {
      setBusy(false)
    }
  }

  const confirmReplace = async (): Promise<void> => {
    const files = pending
    setPending(null)
    if (files) await ingestFiles(files, true)
  }

  return {
    ingestFiles,
    busy,
    error,
    pending: pending !== null,
    confirmReplace,
    cancelReplace: () => setPending(null),
  }
}
