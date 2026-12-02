import { useState } from 'react'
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

function buildInWorker(req: ExportRequest, transfer: Transferable[]): Promise<ExportResponse> {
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
    worker.postMessage(req, transfer)
  })
}

export function useExport() {
  const { t } = useTranslation('common')
  const view = useSizingView()
  const health = useHealthView(view.summary)
  const constraints = useSessionStore((s) => s.layoutConstraints)
  const layout = useLayoutView(view.summary, constraints)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function exportAs(
    kind: ExportRequest['kind'],
    opts: { locale: ExportLocale; logo: ExportModel['logo'] },
  ): Promise<void> {
    setError(null)
    setBusy(true)
    try {
      const s = useSessionStore.getState()
      const model = buildExportModel({
        rows: s.rows ?? [],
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
        translate: (key, o) => String(i18n.getFixedT(opts.locale)(key, o)),
      })
      const res = await buildInWorker(
        { kind, model, strings: buildExportStrings(opts.locale) },
        opts.logo ? [opts.logo.bytes.buffer as ArrayBuffer] : [],
      )
      if (res.kind === 'ok') download(res.bytes, res.filename, MIME[kind])
      else setError(t('export_failed'))
    } catch {
      setError(t('export_failed'))
    } finally {
      setBusy(false)
    }
  }

  return { exportAs, busy, error }
}
