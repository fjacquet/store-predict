/** Blob + object URL + anchor click; the URL is revoked after the browser has started the download. */
export function download(bytes: BlobPart, filename: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000) // older Safari cancels the download if revoked sooner
}
