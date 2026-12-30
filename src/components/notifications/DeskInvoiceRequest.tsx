'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { getFirebaseApp } from '@/lib/firebase'
import { DESK_TEAM } from '@/lib/desk/threadModel'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import styles from './DeskInvoiceRequest.module.css'

export type InvoiceDeskState = {
  enabled: boolean
  request: null | {
    id: string
    amountZar?: number | null
    paymentReference?: string
    createdAtMs?: number
    invoices?: Array<{ id: string; supplierName?: string | null; totalZar?: number | null }>
    reads?: Array<{
      bankName?: string | null
      accountNumber?: string | null
      accountHolderName?: string | null
      supplierName?: string | null
    }>
  }
}

export function useInvoiceDeskState() {
  const [state, setState] = useState<InvoiceDeskState>({ enabled: false, request: null })
  const refresh = useCallback(async () => {
    try {
      const fn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), 'desk_invoiceRequestState')
      const data = (await fn({})).data as InvoiceDeskState
      setState({ enabled: Boolean(data.enabled), request: data.request || null })
    } catch {
      setState({ enabled: false, request: null })
    }
  }, [])
  useEffect(() => {
    void refresh()
    const id = window.setInterval(() => void refresh(), 15000)
    return () => window.clearInterval(id)
  }, [refresh])
  return { state, refresh }
}

function zarLabel(amount?: number | null) {
  if (!amount) return ''
  if (amount >= 1_000_000) return `R ${(amount / 1_000_000).toFixed(1).replace(/\.0$/, '')} million`
  return `R ${Math.round(amount).toLocaleString('en-US')}`
}

export function DeskInvoiceRequest({
  state,
  onChanged,
}: {
  state: InvoiceDeskState
  onChanged?: () => void
}) {
  const fileRef = useRef<HTMLInputElement | null>(null)
  const request = state.request
  if (!state.enabled || !request) return null
  const invoices = request.invoices || []
  const arrived = invoices.length > 0
  const amount = zarLabel(request.amountZar)

  const upload = async (file: File) => {
    const buf = await file.arrayBuffer()
    const bytes = new Uint8Array(buf)
    let binary = ''
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
    const tokenFn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), 'desk_invoiceRequestState')
    const latest = (await tokenFn({})).data as InvoiceDeskState & { request?: { token?: string } }
    const token = (latest.request as { token?: string } | null)?.token
    if (!token) return
    const uploadFn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), 'invoice_upload')
    await uploadFn({
      token,
      fileName: file.name,
      contentType: file.type || 'image/jpeg',
      base64: btoa(binary),
    })
    onChanged?.()
  }

  const textLink = async () => {
    const fn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), 'desk_resendInvoiceSms')
    await fn({})
  }

  return (
    <article className={styles.message}>
      <div className={styles.pill}>
        <SpeakerAvatar agent="sam" size={32} shape="circle" />
        <span>{DESK_TEAM.sam.name}</span>
      </div>
      <div className={styles.card}>
        <h2>Show us the supplier invoice.</h2>
        <p>
          For your {amount || 'payout'}
          {request.createdAtMs
            ? ` · ${new Date(request.createdAtMs).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
            : ''}
        </p>
        {!arrived ? (
          <div className={styles.actions}>
            <button type="button" className={styles.black} onClick={() => fileRef.current?.click()}>
              Take a photo
            </button>
            <button type="button" className={styles.white} onClick={() => fileRef.current?.click()}>
              Choose a file
            </button>
            <button type="button" className={styles.white} onClick={() => void textLink()}>
              Text me the link
            </button>
          </div>
        ) : (
          <div className={styles.reply}>
            {invoices.map((row) => (
              <div key={row.id}>
                {row.supplierName || 'Invoice'} · {zarLabel(row.totalZar)}
              </div>
            ))}
          </div>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/pdf,image/*"
        capture="environment"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void upload(file)
        }}
      />
    </article>
  )
}
