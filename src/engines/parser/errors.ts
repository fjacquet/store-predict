export type IngestionParams = Record<string, string | number>

// English text for Error.message (logs, tests). The UI translates `code` via upload:ingest.<code>.
const MESSAGES = {
  file_count: () => 'Provide 1 to 5 files: up to 4 RVTools and at most one LiveOptics.',
  same_format: () => 'Upload at most one LiveOptics file, together with 1 to 4 RVTools files.',
  unsupported_type: (p) =>
    `Unsupported file type: .${p.ext}. Please upload .xlsx (RVTools or LiveOptics) or .csv (LiveOptics).`,
  csv_not_liveoptics: () =>
    "CSV file does not appear to be a LiveOptics export. Expected columns like 'VM Name' or 'VM OS'.",
  csv_read_failed: () => 'Failed to read CSV file.',
  xlsx_invalid: () => 'File does not appear to be a valid .xlsx file',
  xlsx_open_failed: (p) => `Cannot open Excel file: ${p.name}. Is it a valid .xlsx?`,
  xlsx_unknown: () =>
    "Excel file does not appear to be RVTools or LiveOptics. Expected a 'vInfo' or 'VMs' sheet.",
  rvtools_no_vinfo: () => "Cannot read RVTools file. Expected an xlsx file with a 'vInfo' sheet.",
  liveoptics_no_vms: () => "Cannot read LiveOptics file. Expected an xlsx file with a 'VMs' sheet.",
  missing_columns: (p) =>
    `Missing required columns: [${p.missing}]. Available columns (first 15): [${p.available}]`,
  zip_invalid: () => 'File does not appear to be a valid .zip file',
  zip_corrupt: () => 'Uploaded .zip file is not a valid ZIP archive',
  zip_member_name: (p) => `Invalid archive member name: ${p.name}`,
  zip_too_large: (p) => `ZIP archive uncompressed content exceeds the ${p.limit} MB limit`,
  zip_no_xlsx: () =>
    'No xlsx file found in ZIP. Please upload a ZIP archive containing a LiveOptics or RVTools .xlsx file.',
} satisfies Record<string, (p: IngestionParams) => string>

export type IngestionCode = keyof typeof MESSAGES

export class IngestionError extends Error {
  readonly code: IngestionCode
  readonly params: IngestionParams
  readonly details?: string

  constructor(code: IngestionCode, params: IngestionParams = {}, details?: string) {
    super(MESSAGES[code](params))
    this.name = 'IngestionError'
    this.code = code
    this.params = params
    this.details = details
  }
}
