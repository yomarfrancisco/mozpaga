'use client'

import QRCode from 'qrcode'
import type { ActivityItem } from '@/store/activity'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { doc, getDoc } from 'firebase/firestore'
import {
  buildPayoutProofFields,
  type PayoutProofFields,
  type PublicPayoutProofRecord,
} from '@/lib/notifications/payoutProofModel'
import { renderPayoutProofPdf, type ProofIo } from '@/lib/notifications/payoutProofRender'
import {
  desktopProofDialogOpen,
  openDesktopProofDialog,
} from '@/lib/notifications/payoutProofViewer'

async function fetchAsDataUrl(path: string): Promise<string | null> {
  try {
    const url = path.startsWith('http') ? path : `${window.location.origin}${path}`
    const res = await fetch(url)
    if (!res.ok) return null
    const blob = await res.blob()
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result || ''))
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function fetchAsBase64(path: string): Promise<string | null> {
  try {
    const url = path.startsWith('http') ? path : `${window.location.origin}${path}`
    const res = await fetch(url)
    if (!res.ok) return null
    const buf = await res.arrayBuffer()
    let binary = ''
    const bytes = new Uint8Array(buf)
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      const slice = bytes.subarray(i, Math.min(i + chunk, bytes.length))
      for (let j = 0; j < slice.length; j++) {
        binary += String.fromCharCode(slice[j]!)
      }
    }
    return btoa(binary)
  } catch {
    return null
  }
}

function browserProofIo(): ProofIo {
  return {
    loadDataUrl: fetchAsDataUrl,
    loadBase64: fetchAsBase64,
    qr: (url) =>
      QRCode.toDataURL(url, {
        margin: 1,
        width: 256,
        errorCorrectionLevel: 'M',
        color: { dark: '#18181B', light: '#FFFFFF' },
      }),
  }
}

function isTouchPhone(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/Android|iPhone|iPod|Mobile/i.test(ua)) return true
  // iPadOS desktop UA
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}

/**
 * Show the PDF. window.open(blob) is blocked after async work on mobile.
 * On phones, blob + download opens the system PDF viewer (Quick Look / Chrome).
 * On desktop, use an in-app iframe overlay.
 */
function openPdfViewer(blob: Blob, filename: string): void {
  if (desktopProofDialogOpen()) {
    openDesktopProofDialog(blob, filename)
    return
  }
  const pdfBlob =
    blob.type === 'application/pdf'
      ? blob
      : new Blob([blob], { type: 'application/pdf' })
  const url = URL.createObjectURL(pdfBlob)

  if (isTouchPhone()) {
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.rel = 'noopener'
    link.style.display = 'none'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    // Keep blob alive while the system viewer loads.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return
  }

  const existing = document.getElementById('paga-pop-pdf-viewer')
  if (existing) existing.remove()

  const root = document.createElement('div')
  root.id = 'paga-pop-pdf-viewer'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-label', 'Proof of payment')
  Object.assign(root.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483646',
    background: '#0a0a0a',
    display: 'flex',
    flexDirection: 'column',
  } as CSSStyleDeclaration)

  const bar = document.createElement('div')
  Object.assign(bar.style, {
    flex: '0 0 auto',
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    padding: '12px 14px',
    background: '#111',
    color: '#f5f5f5',
    fontFamily: 'system-ui, -apple-system, sans-serif',
  } as CSSStyleDeclaration)

  const title = document.createElement('div')
  title.textContent = filename
  Object.assign(title.style, {
    flex: '1',
    minWidth: '0',
    fontSize: '14px',
    fontWeight: '600',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  } as CSSStyleDeclaration)

  const closeBtn = document.createElement('button')
  closeBtn.type = 'button'
  closeBtn.textContent = 'Close'
  Object.assign(closeBtn.style, {
    appearance: 'none',
    border: '0',
    borderRadius: '10px',
    padding: '10px 12px',
    background: '#2a2a2a',
    color: '#fff',
    fontSize: '14px',
    fontWeight: '600',
    cursor: 'pointer',
  } as CSSStyleDeclaration)
  closeBtn.onclick = () => {
    root.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
  }

  bar.appendChild(title)
  bar.appendChild(closeBtn)

  const frame = document.createElement('iframe')
  frame.title = filename
  frame.src = url
  Object.assign(frame.style, {
    flex: '1',
    width: '100%',
    border: '0',
    background: '#525659',
  } as CSSStyleDeclaration)

  root.appendChild(bar)
  root.appendChild(frame)
  document.body.appendChild(root)
}

async function triggerDownload(blob: Blob, filename: string): Promise<void> {
  openPdfViewer(blob, filename)
}

async function loadExtras(item: ActivityItem): Promise<{
  beneficiaryName: string | null
  payerName: string | null
  payinAmountMzn: number | null
  receivedAtMs: number | null
  fxRate: number | null
  paymentReference: string | null
  bankConfirmationRef: string | null
}> {
  const auth = getFirebaseAuth()
  const user = auth.currentUser
  let beneficiaryName: string | null = null
  let payerName: string | null =
    user?.displayName?.trim() || user?.email?.split('@')[0] || null
  let payinAmountMzn: number | null = null
  let receivedAtMs: number | null =
    typeof item.payoutArrivedAtMs === 'number' ? item.payoutArrivedAtMs : null
  let fxRate: number | null =
    typeof item.routingPlan?.rate === 'number' ? item.routingPlan.rate : null
  let paymentReference: string | null = String(item.paymentReference || '').trim() || null
  let bankConfirmationRef: string | null = null

  if (!user) {
    return {
      beneficiaryName,
      payerName,
      payinAmountMzn,
      receivedAtMs,
      fxRate,
      paymentReference,
      bankConfirmationRef,
    }
  }

  try {
    const db = getFirestoreDb()
    const [userSnap, zarSnap, txSnap] = await Promise.all([
      getDoc(doc(db, 'users', user.uid)),
      getDoc(doc(db, 'users', user.uid, 'wallets', 'cashZAR')),
      item.txId ? getDoc(doc(db, 'transactions', item.txId)) : Promise.resolve(null),
    ])
    const profile = userSnap.data() || {}
    payerName =
      (typeof profile.fullName === 'string' && profile.fullName.trim()) || payerName

    const zar = zarSnap.data() || {}
    const details = (zar.firstPayoutDetails || {}) as {
      accountHolderName?: string
    }
    beneficiaryName =
      (typeof details.accountHolderName === 'string' && details.accountHolderName.trim()) ||
      null
    if (typeof zar.firstPayoutMznReceived === 'number' && zar.firstPayoutMznReceived > 0) {
      payinAmountMzn = zar.firstPayoutMznReceived
    }
    if (typeof zar.firstPayoutMznLandedAtMs === 'number' && zar.firstPayoutMznLandedAtMs > 0) {
      receivedAtMs = zar.firstPayoutMznLandedAtMs
    }
    if (typeof zar.firstPayoutSellRate === 'number' && zar.firstPayoutSellRate > 0) {
      fxRate = zar.firstPayoutSellRate
    }

    const tx = txSnap && 'exists' in txSnap && txSnap.exists() ? txSnap.data() || {} : null
    if (tx) {
      const refCandidates = [
        tx.bankConfirmationRef,
        tx.receivingBankRef,
        tx.bankStatementId,
        tx.externalBankRef,
        tx.bankTxnId,
      ]
      for (const c of refCandidates) {
        if (typeof c === 'string' && c.trim()) {
          bankConfirmationRef = c.trim()
          break
        }
      }
      if (
        typeof tx.destinationAccountHolder === 'string' &&
        tx.destinationAccountHolder.trim()
      ) {
        beneficiaryName = tx.destinationAccountHolder.trim()
      }
    }

    const fromItem = (item as { bankConfirmationRef?: string }).bankConfirmationRef
    if (!bankConfirmationRef && typeof fromItem === 'string' && fromItem.trim()) {
      bankConfirmationRef = fromItem.trim()
    }
  } catch (error) {
    console.warn('[PoP] extras load failed', error)
  }

  return {
    beneficiaryName,
    payerName,
    payinAmountMzn,
    receivedAtMs,
    fxRate,
    paymentReference,
    bankConfirmationRef,
  }
}

async function publishPublicProof(fields: PayoutProofFields): Promise<void> {
  const user = getFirebaseAuth().currentUser
  if (!user) return
  try {
    const token = await user.getIdToken()
    const record: PublicPayoutProofRecord = {
      id: fields.proofId,
      documentNo: fields.documentNo,
      statusLabel: fields.statusLabel,
      payoutAmountLabel: fields.payoutAmountLabel,
      payoutAmountZar: fields.payoutAmountZar,
      beneficiaryName: fields.beneficiaryName,
      payoutBankName: fields.payoutBankName,
      payoutAccountLast4: fields.payoutAccountLast4,
      paidAtLabel: fields.paidAtLabel,
      paymentReference: fields.paymentReference,
      payinId: fields.payinId,
      partNo: fields.partNo,
      partTotal: fields.partTotal,
      issuedAtMs: Date.now(),
    }
    await fetch('/api/payout-proof/publish', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(record),
    })
  } catch (error) {
    console.warn('[PoP] publish verify record failed', error)
  }
}

/**
 * Generate a one-page A4 proof-of-payment PDF for a confirmed desk payout.
 */
export async function downloadPayoutProofPdf(
  item: ActivityItem,
  feed?: ActivityItem[] | null
): Promise<{ omittedBankConfirmation: boolean }> {
  const extras = await loadExtras(item)
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.mozpaga.xyz'
  const fields = buildPayoutProofFields(item, feed, { ...extras, origin })

  const doc = await renderPayoutProofPdf([fields], browserProofIo())

  const blob = doc.output('blob')
  const filename = `paga-proof-${fields.documentNo.toLowerCase()}.pdf`
  await publishPublicProof(fields)
  await triggerDownload(blob, filename)

  return { omittedBankConfirmation: !fields.bankConfirmationRef }
}

/**
 * One proof PDF for every paid part on a calendar day.
 * Each part is a page of the existing proof-of-payment document.
 */
export async function downloadDayPayoutProofPdf(
  items: ActivityItem[],
  feed?: ActivityItem[] | null
): Promise<void> {
  if (!items.length) return
  if (items.length === 1) {
    await downloadPayoutProofPdf(items[0]!, feed)
    return
  }
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.mozpaga.xyz'
  const pages: PayoutProofFields[] = []
  for (const item of items) {
    const extras = await loadExtras(item)
    const fields = buildPayoutProofFields(item, feed, { ...extras, origin })
    pages.push(fields)
    await publishPublicProof(fields)
  }
  const doc = await renderPayoutProofPdf(pages, browserProofIo())
  const blob = doc.output('blob')
  const stamp = pages[0]?.documentNo?.toLowerCase() || 'day'
  await triggerDownload(blob, `paga-proof-${stamp}.pdf`)
}
