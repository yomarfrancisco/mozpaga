'use client'

/**
 * Ops attach the client's real supplier invoice to a bank transfer.
 * Open /internal/speed-records while logged in as ops.
 * Bank instruction wording stays on the invoice number.
 */
import { useCallback, useEffect, useState } from 'react'
import { getFirebaseApp, getFirebaseAuth, getFirebaseStorage } from '@/lib/firebase'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { ref, uploadBytes } from 'firebase/storage'

type SpeedRow = {
  paymentId: string
  pathId: string | null
  amountZar: number | null
  invoiceOnFile: 'yes' | 'no' | 'unknown'
  pagaCode: string | null
  bankStartedAt: string | null
  floatFreeAt: string | null
  promisedHours: number
}

const btn: React.CSSProperties = {
  padding: '10px 14px',
  borderRadius: 8,
  border: '1px solid #111',
  background: '#111',
  color: '#fff',
  cursor: 'pointer',
  fontSize: 14,
}

const MAX_BYTES = 10 * 1024 * 1024

function safePathPart(value: string, fallback: string, max = 120): string {
  return value.replace(/[^\w.-]+/g, '_').slice(0, max) || fallback
}

function invoiceContentType(file: File): string {
  if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) return 'application/pdf'
  if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) return 'image/jpeg'
  if (file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')) return 'image/png'
  if (file.type === 'image/webp' || file.name.toLowerCase().endsWith('.webp')) return 'image/webp'
  throw new Error('Attach a PDF or photo of the supplier invoice.')
}

export default function SpeedRecordsPage() {
  const [rows, setRows] = useState<SpeedRow[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [invoiceRef, setInvoiceRef] = useState<Record<string, string>>({})
  const [invoiceFile, setInvoiceFile] = useState<Record<string, File | null>>({})
  const [checked, setChecked] = useState<Record<string, boolean>>({})
  const [loaded, setLoaded] = useState(false)
  const [checks, setChecks] = useState<
    Array<{
      id: string
      kind: string
      paymentReference?: string
      previewUrl?: string | null
      read?: {
        supplierName?: string | null
        importerName?: string | null
        invoiceNumber?: string | null
        totalZar?: number | null
        bankName?: string | null
        accountNumber?: string | null
        accountHolderName?: string | null
      } | null
      flags?: Record<string, boolean>
    }>
  >([])
  const [selected, setSelected] = useState<string | null>(null)
  const [phoneConfirmed, setPhoneConfirmed] = useState(false)
  const [linkingOnFile, setLinkingOnFile] = useState(false)
  const [askReason, setAskReason] = useState('')

  const call = useCallback(async (name: string, data: Record<string, unknown> = {}) => {
    const fn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), name)
    return (await fn(data)).data as Record<string, unknown>
  }, [])

  const refresh = useCallback(async () => {
    try {
      const res = (await call('ops_listSpeedPayments')) as { rows: SpeedRow[] }
      setRows(res.rows || [])
      try {
        const invoiceRes = (await call('ops_listInvoiceChecks')) as { rows: typeof checks }
        setChecks(invoiceRes.rows || [])
        setSelected((current) => current || invoiceRes.rows?.[0]?.id || null)
      } catch {
        setChecks([])
      }
      setError('')
      setLoaded(true)
    } catch {
      setError('Could not load bank-transfer payments.')
    }
  }, [call])

  useEffect(() => {
    void refresh()
    const retrySoon = window.setTimeout(() => {
      void refresh()
    }, 1500)
    const retryAgain = window.setTimeout(() => {
      void refresh()
    }, 4000)
    const id = window.setInterval(() => {
      void refresh()
    }, 20_000)
    return () => {
      window.clearTimeout(retrySoon)
      window.clearTimeout(retryAgain)
      window.clearInterval(id)
    }
  }, [refresh])

  const attach = async (row: SpeedRow) => {
    const refText = String(invoiceRef[row.paymentId] || '').trim()
    const file = invoiceFile[row.paymentId]
    if (!refText) {
      setError('Enter the client supplier invoice reference.')
      return
    }
    if (!file) {
      setError('Attach the supplier invoice document.')
      return
    }
    if (!checked[row.paymentId]) {
      setError('Confirm that a person checked the supplier invoice.')
      return
    }
    setBusy(row.paymentId)
    try {
      const contentType = invoiceContentType(file)
      if (file.size <= 0 || file.size >= MAX_BYTES) {
        throw new Error('The supplier invoice must be smaller than 10 MB.')
      }
      const user = getFirebaseAuth().currentUser
      if (!user) throw new Error('Sign in as ops to attach the invoice.')
      const documentVersion = `${Date.now()}`
      const documentName = file.name
      const storagePath = `clientSupplierInvoices/${user.uid}/${safePathPart(row.paymentId, 'payment', 180)}/${safePathPart(documentVersion, 'v1', 80)}/${safePathPart(documentName, 'invoice.pdf', 120)}`
      await uploadBytes(ref(getFirebaseStorage(), storagePath), file, { contentType })
      await call('ops_attachClientSupplierInvoice', {
        economicPaymentId: row.paymentId,
        invoiceRef: refText,
        documentName,
        documentVersion,
        checkedByPerson: true,
      })
      await refresh()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not attach that invoice.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        overflowY: 'auto',
        background: '#fff',
        zIndex: 50,
      }}
    >
      <main
        style={{
          maxWidth: 760,
          margin: '0 auto',
          padding: '24px 16px calc(96px + env(safe-area-inset-bottom))',
          fontFamily: 'system-ui, sans-serif',
          fontSize: 14,
          lineHeight: 1.45,
        }}
      >
        <h1 style={{ fontSize: 20, marginBottom: 4 }}>Invoices to check</h1>
        {checks.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr 280px', gap: 16, marginBottom: 28 }}>
            <div>
              {checks.map((row) => (
                <button
                  key={row.id}
                  onClick={() => setSelected(row.id)}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    marginBottom: 8,
                    padding: 10,
                    borderRadius: 10,
                    border: selected === row.id ? '1px solid #111' : '1px solid #ddd',
                    background: '#fff',
                  }}
                >
                  <strong>{row.read?.supplierName || row.paymentReference || row.id}</strong>
                  <div style={{ color: '#666' }}>
                    {row.paymentReference}
                    {row.flags?.invoiceNumberUsedBefore ? ' · invoice used before' : ''}
                    {row.flags?.noReply ? ' · no reply' : ''}
                    {row.flags?.wrongCurrency ? ' · wrong currency' : ''}
                    {row.flags?.unclearTotal ? ' · unclear total' : ''}
                  </div>
                </button>
              ))}
            </div>
            <div>
              {checks.find((row) => row.id === selected)?.previewUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={checks.find((row) => row.id === selected)?.previewUrl || ''}
                  alt=""
                  style={{ width: '100%', borderRadius: 12, background: '#111' }}
                />
              ) : (
                <p>No document preview.</p>
              )}
            </div>
            <div>
              {(() => {
                const row = checks.find((item) => item.id === selected)
                if (!row) return null
                return (
                  <>
                    <h2 style={{ marginTop: 0 }}>
                      {row.read?.totalZar ? `R ${Math.round(row.read.totalZar).toLocaleString('en-US')}` : 'Unread'}
                    </h2>
                    <p>Supplier {row.read?.supplierName || '—'}</p>
                    <p>Importer {row.read?.importerName || '—'}</p>
                    <p>Invoice {row.read?.invoiceNumber || '—'}</p>
                    <p>Payment {row.paymentReference || '—'}</p>
                    <p>
                      Pay to {row.read?.accountHolderName || row.read?.supplierName || '—'}{' '}
                      {row.read?.bankName || ''} {row.read?.accountNumber || ''}
                    </p>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input type="checkbox" checked={phoneConfirmed} onChange={(e) => setPhoneConfirmed(e.target.checked)} />
                      Account confirmed by phone
                    </label>
                    <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                      <input type="checkbox" checked={linkingOnFile} onChange={(e) => setLinkingOnFile(e.target.checked)} />
                      Linking document on file
                    </label>
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button
                        style={btn}
                        onClick={() =>
                          void call('ops_approveDepositInvoice', {
                            invoiceId: row.id,
                            phoneConfirmed,
                            linkingDocumentOnFile: linkingOnFile,
                            firstTimePaid: true,
                            notOnInvoice: false,
                          }).then(() => refresh())
                        }
                      >
                        Approve
                      </button>
                      <button
                        style={{ ...btn, background: '#fff', color: '#111' }}
                        onClick={() =>
                          void call('ops_askAgainInvoice', { requestId: row.id, reason: askReason || 'Please send the invoice again.' }).then(
                            () => refresh()
                          )
                        }
                      >
                        Ask again
                      </button>
                    </div>
                    <input
                      value={askReason}
                      onChange={(e) => setAskReason(e.target.value)}
                      placeholder="Short reason"
                      style={{ marginTop: 8, width: '100%', padding: 8 }}
                    />
                  </>
                )
              })()}
            </div>
          </div>
        ) : null}
        <h1 style={{ fontSize: 20, marginBottom: 4 }}>Bank-transfer records</h1>
        <p style={{ color: '#666', marginTop: 0 }}>
          Attach the client’s real supplier invoice and confirm a person checked the document. The
          PAGA code is for matching bank mail. The bank instruction still uses the invoice number.
        </p>
        {error ? <p style={{ color: '#a40000' }}>{error}</p> : null}
        {!error && !loaded ? <p>Loading bank-transfer payments.</p> : null}
        {!error && loaded && rows.length === 0 ? <p>No bank-transfer payments are recorded yet.</p> : null}
        {rows.map((row) => (
          <div
            key={row.paymentId}
            style={{ border: '1px solid #ddd', borderRadius: 10, padding: 14, margin: '0 0 12px' }}
          >
            <strong>{row.paymentId}</strong>
            <p style={{ margin: '6px 0', color: '#666' }}>
              {row.amountZar != null ? `R${row.amountZar.toLocaleString('en-ZA')}` : 'Amount unknown'}
              {row.pathId ? ` · ${row.pathId}` : ''}
              {` · invoice ${row.invoiceOnFile}`}
              {row.pagaCode ? ` · ${row.pagaCode}` : ''}
            </p>
            <p style={{ margin: '6px 0', color: '#666' }}>
              Bank start: {row.bankStartedAt || 'waiting'} · Float free: {row.floatFreeAt || 'waiting'} ·
              Promise: {row.promisedHours} hours
            </p>
            {row.invoiceOnFile !== 'yes' ? (
              <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
                <input
                  value={invoiceRef[row.paymentId] || ''}
                  onChange={(event) =>
                    setInvoiceRef((current) => ({ ...current, [row.paymentId]: event.target.value }))
                  }
                  placeholder="Client supplier invoice"
                  style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #ccc' }}
                />
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(event) =>
                    setInvoiceFile((current) => ({
                      ...current,
                      [row.paymentId]: event.target.files?.[0] || null,
                    }))
                  }
                />
                <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(checked[row.paymentId])}
                    onChange={(event) =>
                      setChecked((current) => ({ ...current, [row.paymentId]: event.target.checked }))
                    }
                  />
                  A person checked this supplier invoice document
                </label>
                <button style={btn} onClick={() => void attach(row)} disabled={busy !== null}>
                  {busy === row.paymentId ? 'Saving…' : 'Mark on file'}
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </main>
    </div>
  )
}
