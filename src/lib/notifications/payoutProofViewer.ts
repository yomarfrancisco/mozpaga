type ProofView = {
  url: string
  filename: string
  blob: Blob
}

type Listener = (view: ProofView | null) => void

let current: ProofView | null = null
const listeners = new Set<Listener>()

function emit() {
  listeners.forEach((listener) => listener(current))
}

export function desktopProofDialogOpen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 1200px)').matches
}

export function openDesktopProofDialog(blob: Blob, filename: string): void {
  const pdfBlob = blob.type === 'application/pdf' ? blob : new Blob([blob], { type: 'application/pdf' })
  if (current) URL.revokeObjectURL(current.url)
  current = {
    blob: pdfBlob,
    filename,
    url: URL.createObjectURL(pdfBlob),
  }
  emit()
}

export function closeDesktopProofDialog(): void {
  if (!current) return
  const url = current.url
  current = null
  emit()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

export function downloadDesktopProof(): void {
  if (!current) return
  const link = document.createElement('a')
  link.href = current.url
  link.download = current.filename
  link.rel = 'noopener'
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}

export function getDesktopProofView(): ProofView | null {
  return current
}

export function onDesktopProofView(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
