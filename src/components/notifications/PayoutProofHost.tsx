'use client'

import { useEffect, useState } from 'react'
import {
  closeDesktopProofDialog,
  downloadDesktopProof,
  getDesktopProofView,
  onDesktopProofView,
} from '@/lib/notifications/payoutProofViewer'
import { PayoutProofDialog } from './PayoutProofDialog'

export function PayoutProofHost() {
  const [view, setView] = useState(() => getDesktopProofView())

  useEffect(() => onDesktopProofView(setView), [])

  if (!view) return null

  return (
    <PayoutProofDialog
      url={view.url}
      filename={view.filename}
      onClose={closeDesktopProofDialog}
      onDownload={downloadDesktopProof}
    />
  )
}
