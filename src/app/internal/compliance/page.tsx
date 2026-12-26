'use client'

/**
 * Ops compliance desk for residual EFT instructions above US$5,000.
 * Open /internal/compliance while logged in as ops.
 */
import { useCallback, useEffect, useState } from 'react'
import { getFirebaseApp } from '@/lib/firebase'
import { getFunctions, httpsCallable } from 'firebase/functions'

type HeldRow = {
  docId: string
  amountZar: number
  amountUsd: number
  queueKey: string
  heldAt: string | null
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

const fmtZar = (n: number) =>
  `R${n.toLocaleString('en-ZA', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`

const fmtUsd = (n: number) =>
  `US$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function ComplianceDeskPage() {
  const [rows, setRows] = useState<HeldRow[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const call = useCallback(async (name: string, data: Record<string, unknown> = {}) => {
    const fn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), name)
    return (await fn(data)).data as Record<string, unknown>
  }, [])

  const refresh = useCallback(async () => {
    try {
      const res = (await call('ops_listHeldResidualEft')) as { rows: HeldRow[] }
      setRows(res.rows || [])
      setError('')
    } catch (err) {
      setError('Could not load held residual EFT instructions.')
    }
  }, [call])

  useEffect(() => {
    void refresh()
    const id = window.setInterval(() => {
      void refresh()
    }, 20_000)
    return () => window.clearInterval(id)
  }, [refresh])

  const approve = async (row: HeldRow) => {
    if (!window.confirm(`Approve residual EFT ${fmtZar(row.amountZar)} (${fmtUsd(row.amountUsd)})?`)) return
    setBusy(row.docId)
    try {
      await call('ops_approveResidualEft', { docId: row.docId, amountUsd: row.amountUsd })
      await refresh()
    } catch (err) {
      setError('Approval failed.')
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
        overflowX: 'hidden',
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
        <h1 style={{ fontSize: 20, marginBottom: 4 }}>Compliance desk</h1>
        <p style={{ color: '#666', marginTop: 0 }}>
          Residual EFT instructions above US$5,000 stay held until an officer approves them. Approval
          records the decision and retries the bank instruction.
        </p>
        {error ? <p style={{ color: '#a40000' }}>{error}</p> : null}
        {!error && rows.length === 0 ? <p>No residual EFT instructions are waiting for approval.</p> : null}
        {rows.map((row) => (
          <div
            key={row.docId}
            style={{ border: '1px solid #ddd', borderRadius: 10, padding: 14, margin: '0 0 12px' }}
          >
            <strong>
              {fmtZar(row.amountZar)} · {fmtUsd(row.amountUsd)}
            </strong>
            <p style={{ margin: '6px 0', color: '#666' }}>
              {row.queueKey || 'residual queue'}
              {row.heldAt ? ` · held ${row.heldAt}` : ''}
            </p>
            <button style={btn} onClick={() => void approve(row)} disabled={busy !== null}>
              {busy === row.docId ? 'Approving…' : 'Approve and send'}
            </button>
          </div>
        ))}
      </main>
    </div>
  )
}
