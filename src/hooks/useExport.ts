import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { buildExportStrings } from '@/app/export/exportStrings'
import { DRR_TABLE } from '@/data/reference'
import { download } from '@/download'
import { buildExportModel, type ExportLocale, type ExportModel } from '@/engines/export/model'
import i18n from '@/i18n'
import { useSessionStore } from '@/store/sessionStore'
import type { ExportRequest, ExportResponse } from '@/worker/handleExport'
import { useHealthView, useLayoutView, useSizingView } from './useSizingView'

const MIME = {
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
}

function buildInWorker(req: ExportRequest): Promise<ExportResponse> {
  const worker = new Worker(new URL('../worker/export.worker.ts', import.meta.url), {
    type: 'module',
  })
  return new Promise((resolve) => {
    worker.onmessage = (e: MessageEvent<ExportResponse>) => {
      worker.terminate()
      resolve(e.data)
    }
    const fail = () => {
      worker.terminate()
      resolve({ kind: 'error', code: 'build_failed' })
    }
    worker.onerror = fail
    worker.onmessageerror = fail
    try {
      worker.postMessage(req) // logo is small: cloned, never transferred (would detach the caller's bytes)
    } catch {
      fail()
    }
  })
}

export function useExport() {
  const { t } = useTranslation('common')
  const view = useSizingView()
  const health = useHealthView(view.summary)
  const constraints = useSessionStore((s) => s.layoutConstraints)
  const layout = useLayoutView(view.summary, constraints)
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function exportAs(
    kind: ExportRequest['kind'],
    opts: { locale: ExportLocale; logo: ExportModel['logo'] },
  ): Promise<void> {
    if (inFlight.current) return
    inFlight.current = true
    setError(null)
    setBusy(true)
    try {
      const s = useSessionStore.getState()
      const model = buildExportModel({
        rows: view.inScope,
        summary: view.summary,
        kpis: view.kpis,
        verdicts: view.verdicts,
        overrides: s.overrides,
        settings: s.settings,
        table: DRR_TABLE,
        health,
        layout,
        constraints,
        projectName: s.projectName,
        locale: opts.locale,
        now: new Date(),
        logo: opts.logo,
        translate: (key, o) => String(i18n.getFixedT(opts.locale)(key, o ?? {})),
      })
      const res = await buildInWorker({ kind, model, strings: buildExportStrings(opts.locale) })
      if (res.kind === 'ok') download(res.bytes, res.filename, MIME[kind])
      else setError(t('export_failed'))
    } catch {
      setError(t('export_failed'))
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return { exportAs, busy, error, summary: view.summary, health, recommended: layout.recommended }
}
