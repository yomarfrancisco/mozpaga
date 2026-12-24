'use client'

import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Download, X } from 'lucide-react'
import styles from './PayoutProofDialog.module.css'

export function PayoutProofDialog({
  url,
  filename,
  onClose,
  onDownload,
}: {
  url: string
  filename: string
  onClose: () => void
  onDownload: () => void
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (typeof document === 'undefined') return null

  return createPortal(
    <div className={styles.root} role="presentation">
      <button type="button" className={styles.scrim} aria-label="Close proof" onClick={onClose} />
      <div
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-label="Proof of payment"
      >
        <button
          ref={closeRef}
          type="button"
          className={styles.close}
          aria-label="Close"
          onClick={onClose}
        >
          <X size={22} strokeWidth={2} aria-hidden />
        </button>
        <iframe className={styles.pdf} title={filename} src={url} />
        <button type="button" className={styles.download} onClick={onDownload}>
          <Download size={17} strokeWidth={2.8} aria-hidden />
          <span>Download</span>
        </button>
      </div>
    </div>,
    document.body
  )
}
