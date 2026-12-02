export class IngestionError extends Error {
  readonly details?: string

  constructor(message: string, details?: string) {
    super(message)
    this.name = 'IngestionError'
    this.details = details
  }
}
