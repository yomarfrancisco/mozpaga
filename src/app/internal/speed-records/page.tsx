'use client'

/**
 * Ops attach the client's real supplier invoice to a bank transfer.
 * Open /internal/speed-records while logged in as ops.
 * Bank instruction wording stays on the invoice number.
 */
import { useCallback, useEffect, useState } from 'react'
import { getFirebaseApp } from '@/lib/firebase'
import { getFunctions, httpsCallable } from 'firebase/functions'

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

export default function SpeedRecordsPage() {
  const [rows, setRows] = useState<SpeedRow[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [invoiceRef, setInvoiceRef] = useState<Record<string, string>>({})
  const [loaded, setLoaded] = useState(false)

  const call = useCallback(async (name: string, data: Record<string, unknown> = {}) => {
    const fn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), name)
    return (await fn(data)).data as Record<string, unknown>
  }, [])

  const refresh = useCallback(async () => {
    try {
      const res = (await call('ops_listSpeedPayments')) as { rows: SpeedRow[] }
      setRows(res.rows || [])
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
    const ref = String(invoiceRef[row.paymentId] || '').trim()
    if (!ref) {
      setError('Enter the client supplier invoice reference.')
      return
    }
    setBusy(row.paymentId)
    try {
      await call('ops_attachClientSupplierInvoice', {
        economicPaymentId: row.paymentId,
        invoiceRef: ref,
      })
      await refresh()
    } catch {
      setError('Could not attach that invoice. A system-generated invoice cannot be marked on file.')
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
        <h1 style={{ fontSize: 20, marginBottom: 4 }}>Bank-transfer records</h1>
        <p style={{ color: '#666', marginTop: 0 }}>
          Attach the client’s real supplier invoice before or while the payment is open. The PAGA
          code is for matching bank mail. The bank instruction still uses the invoice number.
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
              <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                <input
                  value={invoiceRef[row.paymentId] || ''}
                  onChange={(event) =>
                    setInvoiceRef((current) => ({ ...current, [row.paymentId]: event.target.value }))
                  }
                  placeholder="Client supplier invoice"
                  style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid #ccc' }}
                />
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
