'use client'

/**
 * Ops release desk — manual payout releases (bank API comes later).
 * Open /internal/releases while logged in as ops.
 *
 * Each row is one due payout slot: who, how much, which account, which reference.
 * Send it on the instant rail, then press "Sent". Only then is the slot marked
 * paid and the paid event shown to the user. A slot not confirmed within 60
 * minutes moves to the next release time on its own.
 */
import { useCallback, useEffect, useState } from 'react'
import { getFirebaseApp } from '@/lib/firebase'
import { getFunctions, httpsCallable } from 'firebase/functions'

type Release = {
  id: string
  journeyId: string
  slotId: string
  userId: string
  userHandle: string
  amountZar: number
  plannedAtMs: number
  reference: string
  beneficiary: {
    bankName: string
    accountHolderName: string
    accountNumber: string
    accountType: string
    branchCode: string
  } | null
}

type SmsRow = {
  id: string
  userId: string
  status: 'queued' | 'sending' | 'sent' | 'failed' | 'skipped_no_phone' | 'skipped'
  error: string | null
  amountZar: number
  partNo: number | null
  partTotal: number | null
  final: boolean
  segments: number | null
  toSuffix: string | null
  bankName: string | null
  last4: string | null
  createdAtMs: number
  links: Array<{ kind: 'part' | 'combined'; tail: string; revoked: boolean; lastOpenedAtMs: number | null }>
}

const SMS_STATUS_LABEL: Record<SmsRow['status'], string> = {
  queued: 'Queued',
  sending: 'Sending',
  sent: 'Sent',
  failed: 'FAILED',
  skipped_no_phone: 'No phone number',
  skipped: 'Skipped',
}

const BANK_LABELS: Record<string, string> = {
  ABSA: 'Absa',
  FNB: 'FNB',
  NEDBANK: 'Nedbank',
  STANDARD: 'Standard Bank',
  DISCOVERY: 'Discovery Bank',
  INVESTEC: 'Investec',
  TYME: 'TymeBank',
}

const fmtZar = (n: number) =>
  `R${n.toLocaleString('en-ZA', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`

const fmtTime = (ms: number) =>
  new Date(ms).toLocaleString('en-GB', {
    timeZone: 'Africa/Johannesburg',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })

const btn: React.CSSProperties = {
  padding: '10px 14px',
  borderRadius: 8,
  border: '1px solid #111',
  background: '#111',
  color: '#fff',
  cursor: 'pointer',
  fontSize: 14,
}

export default function ReleaseDeskPage() {
  const [rows, setRows] = useState<Release[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [nowMs, setNowMs] = useState(() => Date.now())
  // Where the rand was sent from (optional). Prefilled with the last one used.
  const [sourceBanks, setSourceBanks] = useState<string[]>([])
  const [lastBank, setLastBank] = useState('')
  const [pickedBank, setPickedBank] = useState<Record<string, string>>({})
  // Payout SMS log (what was texted, what failed, link kill switch).
  const [smsRows, setSmsRows] = useState<SmsRow[]>([])
  const [smsError, setSmsError] = useState('')

  const call = useCallback(async (name: string, data: Record<string, unknown> = {}) => {
    const fn = httpsCallable(getFunctions(getFirebaseApp(), 'us-central1'), name)
    return (await fn(data)).data as Record<string, unknown>
  }, [])

  const refresh = useCallback(async () => {
    try {
      const res = (await call('ops_listJourneyReleases')) as {
        releases: Release[]
        sourceBanks?: string[]
        lastSourceBank?: string | null
      }
      setRows(res.releases || [])
      if (res.sourceBanks?.length) setSourceBanks(res.sourceBanks)
      // Only fill from the server before this session has chosen one itself.
      setLastBank((cur) => cur || res.lastSourceBank || '')
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    }
    // Separate on purpose: the SMS list failing must never hide the release list.
    try {
      const sms = (await call('ops_listPayoutSms')) as { rows: SmsRow[] }
      setSmsRows(sms.rows || [])
      setSmsError('')
    } catch (err) {
      setSmsError(err instanceof Error ? err.message : 'Could not load the SMS list')
    }
  }, [call])

  useEffect(() => {
    void refresh()
    const id = window.setInterval(() => {
      setNowMs(Date.now())
      void refresh()
    }, 20_000)
    return () => window.clearInterval(id)
  }, [refresh])

  const confirm = async (r: Release) => {
    const bank = pickedBank[r.id] ?? lastBank
    if (!window.confirm(`Confirm ${fmtZar(r.amountZar)} was SENT to ${r.userHandle}?`)) return
    setBusy(r.id)
    try {
      const res = (await call('ops_confirmJourneySlotSent', {
        journeyId: r.journeyId,
        slotId: r.slotId,
        ...(bank ? { sourceBank: bank } : {}),
      })) as { ok: boolean; reason?: string }
      if (!res.ok) setError(`Not confirmed: ${res.reason}`)
      else if (bank) setLastBank(bank)
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Confirm failed')
    } finally {
      setBusy(null)
    }
  }

  const revokeLinks = async (r: SmsRow) => {
    if (!window.confirm('Turn off the proof link(s) in this SMS? Opening them will show "withdrawn".')) return
    setBusy(`sms-${r.id}`)
    try {
      await call('ops_revokeProofLinks', { id: r.id })
      await refresh()
    } catch (err) {
      setSmsError(err instanceof Error ? err.message : 'Revoke failed')
    } finally {
      setBusy(null)
    }
  }

  const resendSms = async (r: SmsRow) => {
    setBusy(`sms-${r.id}`)
    try {
      await call('ops_resendPayoutSms', { id: r.id })
      await refresh()
    } catch (err) {
      setSmsError(err instanceof Error ? err.message : 'Re-send failed')
    } finally {
      setBusy(null)
    }
  }

  const [switchTarget, setSwitchTarget] = useState('')
  const [switchMsg, setSwitchMsg] = useState('')
  const setSwitch = async (enabled: boolean) => {
    setBusy('switch')
    setSwitchMsg('')
    try {
      const target = switchTarget.trim()
      const res = (await call('ops_setPayoutJourneySwitch', {
        enabled,
        ...(target ? { handle: target } : {}),
      })) as { userId: string; handle: string; enabled: boolean }
      setSwitchMsg(
        `Payout journey ${res.enabled ? 'ON' : 'OFF'} for ${res.handle ? `@${res.handle}` : res.userId}`
      )
    } catch (err) {
      setSwitchMsg(err instanceof Error ? err.message : 'Switch failed')
    } finally {
      setBusy(null)
    }
  }

  const runTick = async () => {
    setBusy('tick')
    try {
      await call('ops_runJourneyReleaseTick')
      await refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Tick failed')
    } finally {
      setBusy(null)
    }
  }

  return (
    // The app shell locks the page (html/body are overflow:hidden), so this page is its own
    // scroll container: pinned to the viewport and scrolling vertically inside itself.
    <div
      style={{
        position: 'fixed',
        inset: 0,
        overflowY: 'auto',
        overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
        touchAction: 'pan-y',
        overscrollBehavior: 'contain',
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
      <h1 style={{ fontSize: 20, marginBottom: 4 }}>Release desk</h1>
      <p style={{ color: '#666', marginTop: 0 }}>
        Send each payment on the instant rail, then press Sent. Unconfirmed after 60 minutes → moves to the next
        release time.
      </p>
      <p>
        <button style={btn} onClick={runTick} disabled={busy !== null}>
          Check due slots now
        </button>
      </p>
      <div style={{ border: '1px solid #ddd', borderRadius: 10, padding: 14, margin: '0 0 16px' }}>
        <strong>Payout journey switch</strong>
        <p style={{ margin: '4px 0 8px', color: '#666' }}>
          The journey is on for everyone by default. Turn it off for a user to keep their new pay-ins on the earlier flow (pay-ins already in progress always finish where they started). Leave the field empty for your own account.
        </p>
        <input
          value={switchTarget}
          onChange={(e) => setSwitchTarget(e.target.value)}
          placeholder="handle (optional)"
          style={{ padding: 8, borderRadius: 6, border: '1px solid #bbb', marginRight: 8 }}
        />
        <button style={btn} disabled={busy !== null} onClick={() => void setSwitch(true)}>
          Back to default (on)
        </button>{' '}
        <button style={{ ...btn, background: '#fff', color: '#111' }} disabled={busy !== null} onClick={() => void setSwitch(false)}>
          Turn off
        </button>
        {switchMsg ? <p style={{ marginBottom: 0 }}>{switchMsg}</p> : null}
      </div>
      {error ? <p style={{ color: '#b00020' }}>{error}</p> : null}
      {rows.length === 0 ? <p>Nothing due right now.</p> : null}
      {rows.map((r) => {
        const moveAt = r.plannedAtMs + 60 * 60_000
        const minsLeft = Math.max(0, Math.round((moveAt - nowMs) / 60_000))
        return (
          <div key={r.id} style={{ border: '1px solid #ddd', borderRadius: 10, padding: 14, margin: '0 0 12px' }}>
            <div style={{ fontSize: 16 }}>
              <strong>{fmtZar(r.amountZar)}</strong> to <strong>{r.userHandle}</strong>
            </div>
            <div>
              Due {fmtTime(r.plannedAtMs)} SAST · moves in ~{minsLeft} min if not sent
            </div>
            <div style={{ marginTop: 6 }}>
              {r.beneficiary ? (
                <>
                  {r.beneficiary.bankName} · {r.beneficiary.accountHolderName || '—'} · acc{' '}
                  <strong>{r.beneficiary.accountNumber || '—'}</strong>
                  {r.beneficiary.accountType ? ` (${r.beneficiary.accountType})` : ''}
                  {r.beneficiary.branchCode ? ` · branch ${r.beneficiary.branchCode}` : ''}
                </>
              ) : (
                <strong style={{ color: '#b00020' }}>No bank details on file</strong>
              )}
            </div>
            <div>
              Reference: <strong>{r.reference}</strong>
            </div>
            <div style={{ color: '#888', fontSize: 12 }}>{r.slotId}</div>
            {sourceBanks.length ? (
              <div style={{ marginTop: 8 }}>
                <label>
                  Sent from (optional){' '}
                  <select
                    value={pickedBank[r.id] ?? lastBank}
                    onChange={(e) => setPickedBank((m) => ({ ...m, [r.id]: e.target.value }))}
                    style={{ padding: 6, borderRadius: 6, border: '1px solid #bbb' }}
                  >
                    <option value="">Not recorded</option>
                    {sourceBanks.map((k) => (
                      <option key={k} value={k}>
                        {BANK_LABELS[k] || k}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
            <p style={{ marginBottom: 0 }}>
              <button style={btn} disabled={busy !== null} onClick={() => void confirm(r)}>
                {busy === r.id ? 'Confirming…' : 'Sent'}
              </button>
            </p>
          </div>
        )
      })}
      <h2 style={{ fontSize: 17, margin: '28px 0 4px' }}>Payout SMS</h2>
      <p style={{ color: '#666', marginTop: 0 }}>
        One text per paid payout, with its proof link. A failed text never affects the payout; re-send it once
        the cause (e.g. Twilio balance) is fixed.
      </p>
      {smsError ? <p style={{ color: '#b00020' }}>{smsError}</p> : null}
      {smsRows.length === 0 && !smsError ? <p>No payout SMS yet.</p> : null}
      {[...smsRows]
        .sort((a, b) => Number(b.status === 'failed') - Number(a.status === 'failed') || b.createdAtMs - a.createdAtMs)
        .map((r) => {
          const bad = r.status === 'failed' || r.status === 'skipped_no_phone'
          const anyLive = r.links.some((l) => !l.revoked)
          return (
            <div
              key={r.id}
              style={{
                border: `1px solid ${bad ? '#b00020' : '#ddd'}`,
                borderRadius: 10,
                padding: 12,
                margin: '0 0 10px',
                background: bad ? '#fff5f5' : '#fff',
              }}
            >
              <div>
                <strong style={{ color: bad ? '#b00020' : undefined }}>{SMS_STATUS_LABEL[r.status] || r.status}</strong>{' '}
                · {fmtZar(r.amountZar)}
                {r.partTotal && r.partTotal > 1 ? ` · part ${r.partNo} of ${r.partTotal}${r.final ? ' (final)' : ''}` : ''}
                {r.bankName || r.last4 ? ` · ${r.bankName || ''} ··${r.last4 || ''}` : ''}
              </div>
              <div style={{ color: '#666', fontSize: 12 }}>
                {fmtTime(r.createdAtMs)} SAST · user {r.userId.slice(0, 8)}
                {r.toSuffix ? ` · to …${r.toSuffix}` : ''}
                {r.segments ? ` · ${r.segments} segment${r.segments === 1 ? '' : 's'}` : ''}
              </div>
              {r.error ? <div style={{ color: '#b00020', marginTop: 4 }}>{r.error}</div> : null}
              {r.links.length ? (
                <div style={{ marginTop: 4, fontSize: 12, color: '#444' }}>
                  {r.links.map((l) => (
                    <span key={l.tail} style={{ marginRight: 12 }}>
                      {l.kind === 'combined' ? 'All proofs' : 'Proof'} …{l.tail}
                      {l.revoked ? ' · REVOKED' : l.lastOpenedAtMs ? ` · opened ${fmtTime(l.lastOpenedAtMs)}` : ' · not opened'}
                    </span>
                  ))}
                </div>
              ) : null}
              <div style={{ marginTop: 8 }}>
                {r.status === 'failed' ? (
                  <button style={btn} disabled={busy !== null} onClick={() => void resendSms(r)}>
                    {busy === `sms-${r.id}` ? 'Re-sending…' : 'Re-send'}
                  </button>
                ) : null}{' '}
                {r.links.length && anyLive ? (
                  <button
                    style={{ ...btn, background: '#fff', color: '#111' }}
                    disabled={busy !== null}
                    onClick={() => void revokeLinks(r)}
                  >
                    Revoke link
                  </button>
                ) : null}
              </div>
            </div>
          )
        })}
    </main>
    </div>
  )
}
