'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import {
  verifyCycleBundleInBrowser,
  type BrowserVerifyResult,
} from '@/lib/vault/cycleVerifyBrowser'

type Statement = Record<string, string | number>

const CHARCOAL = '#18181B'
const LILAC = '#F4F2FB'
const MUTED = '#5B5670'

function unitsToUsdc(units: unknown): string {
  try {
    const value = BigInt(String(units || '0'))
    const negative = value < BigInt(0)
    const abs = negative ? -value : value
    const scale = BigInt(1000000)
    const whole = abs / scale
    const frac = (abs % scale).toString().padStart(6, '0').replace(/0+$/, '')
    return `${negative ? '-' : ''}${whole.toString()}${frac ? `.${frac}` : ''}`
  } catch {
    return '—'
  }
}

function unusedUnits(statement: Statement): string {
  try {
    return (
      BigInt(String(statement.committedUnits || '0')) - BigInt(String(statement.deployedUnits || '0'))
    ).toString()
  } catch {
    return '0'
  }
}

function statusCopy(result: BrowserVerifyResult | null): { title: string; detail: string; tone: string } {
  if (!result) {
    return {
      title: 'Not yet checked',
      detail: 'Verify this statement against a Solana RPC you choose. This page does not ask PAGA whether its own statement is valid.',
      tone: '#5B5670',
    }
  }
  if (result.status === 'current') {
    return {
      title: 'Valid and current',
      detail: 'This statement matches the published commitment, belongs to the retained provider binding, and no later correction was found in the checked chain history.',
      tone: '#0F7B4C',
    }
  }
  if (result.status === 'superseded') {
    return {
      title: 'Valid, but superseded',
      detail: 'This historical statement still verifies. A later finalized revision names this commitment.',
      tone: '#9A6700',
    }
  }
  if (result.status === 'conflict') {
    return {
      title: 'Conflicting publications',
      detail: 'The publishing authority has conflicting cycle commitments. Do not treat this statement as current.',
      tone: '#B42318',
    }
  }
  if (result.status === 'inconclusive') {
    return {
      title: 'Inconclusive',
      detail: 'The available evidence is not enough to call this statement current.',
      tone: '#9A6700',
    }
  }
  return {
    title: 'Invalid',
    detail: 'The statement, proof, publisher, network, or provider binding did not verify.',
    tone: '#B42318',
  }
}

export default function CycleProofPage() {
  const [bundleText, setBundleText] = useState('')
  const [bindingSecret, setBindingSecret] = useState('')
  const [rpcUrl, setRpcUrl] = useState('https://api.devnet.solana.com')
  const [publisher, setPublisher] = useState('')
  const [network, setNetwork] = useState('devnet')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<BrowserVerifyResult | null>(null)
  const [error, setError] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)

  const bundle = useMemo(() => {
    try {
      return bundleText.trim() ? (JSON.parse(bundleText) as Record<string, unknown>) : null
    } catch {
      return null
    }
  }, [bundleText])
  const statement = (bundle?.statement || null) as Statement | null
  const status = statusCopy(result)

  async function loadSample(kind: 'partial-r1' | 'partial-r2' | 'idle-r1') {
    setError('')
    setResult(null)
    try {
      const file =
        kind === 'partial-r2'
          ? '/cycle-commitment/provider-partial-proof-r2.json'
          : kind === 'idle-r1'
            ? '/cycle-commitment/provider-idle-proof-r1.json'
            : '/cycle-commitment/provider-partial-proof-r1.json'
      const secretFile =
        kind === 'idle-r1'
          ? '/cycle-commitment/provider-idle-binding.json'
          : '/cycle-commitment/provider-partial-binding.json'
      const [bundleRes, pubRes, secretRes] = await Promise.all([
        fetch(file, { cache: 'no-store' }),
        fetch('/cycle-commitment/publisher-public.json', { cache: 'no-store' }),
        fetch(secretFile, { cache: 'no-store' }),
      ])
      if (!bundleRes.ok) throw new Error('Sample bundle is not published in this deployment yet')
      const loaded = await bundleRes.json()
      setBundleText(JSON.stringify(loaded, null, 2))
      if (pubRes.ok) {
        const pub = (await pubRes.json()) as { publisher?: string; rpcUrl?: string; network?: string }
        if (pub.publisher) setPublisher(pub.publisher)
        if (pub.rpcUrl) setRpcUrl(pub.rpcUrl)
        if (pub.network) setNetwork(pub.network)
      }
      if (secretRes.ok) {
        const secret = (await secretRes.json()) as { bindingSecretHex?: string }
        if (secret.bindingSecretHex) setBindingSecret(secret.bindingSecretHex)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample')
    }
  }

  async function verify() {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const parsed = JSON.parse(bundleText) as Record<string, unknown>
      const expectedPublisher = publisher.trim() || String(parsed.publisher || '')
      const out = await verifyCycleBundleInBrowser({
        bundle: parsed,
        rpcUrl: rpcUrl.trim(),
        expectedPublisher,
        expectedNetwork: network,
        bindingSecretHex: bindingSecret.trim() || null,
      })
      setResult(out)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setBusy(false)
    }
  }

  function downloadBundle() {
    if (!bundleText.trim()) return
    const blob = new Blob([bundleText], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `cycle-statement-${String(bundle?.cycleDay || 'bundle')}-r${String(bundle?.revision || '')}.json`
    link.click()
    URL.revokeObjectURL(url)
  }

  function tamperClosing() {
    if (!bundle || !statement) return
    const next = {
      ...bundle,
      statement: {
        ...statement,
        closingCapitalUnits: String(BigInt(String(statement.closingCapitalUnits || '0')) + BigInt(1)),
      },
    }
    setBundleText(JSON.stringify(next, null, 2))
    setResult(null)
  }

  const previousEarnings =
    statement && Number(statement.revision) > 1
      ? (
          BigInt(String(statement.contractualShareUnits || '0')) -
          BigInt(String(statement.adjustmentsUnits || '0'))
        ).toString()
      : null
  const rows = statement
    ? [
        ['Opening capital', statement.openingCapitalUnits],
        ['Capital committed', statement.committedUnits],
        ['Capital deployed', statement.deployedUnits],
        ['Capital unused', unusedUnits(statement)],
        ['Capital returned', statement.capitalReturnedUnits],
        ['Realised margin', statement.realisedMarginUnits],
        ['Provider earnings', statement.contractualShareUnits],
        ['Withdrawals', statement.withdrawalsUnits],
        ['Closing capital', statement.closingCapitalUnits],
        ['Outstanding capital', statement.outstandingUnits],
      ]
    : []

  return (
    <main
      style={{
        minHeight: '100vh',
        background: LILAC,
        color: CHARCOAL,
        fontFamily: 'var(--font-dm-sans)',
        padding: '28px 16px 80px',
      }}
    >
      <div style={{ maxWidth: 760, margin: '0 auto' }}>
        <p style={{ marginBottom: 10 }}>
          <a href="/proofs" style={{ color: CHARCOAL, fontSize: 13, textDecoration: 'none' }}>
            PAGA proofs
          </a>
        </p>
        <h1 style={{ fontSize: 28, letterSpacing: -0.4, marginBottom: 8 }}>Cycle statement</h1>
        <p style={{ color: MUTED, fontSize: 15, lineHeight: 1.5, marginBottom: 20 }}>
          What happened to this provider’s capital in one settlement cycle. Verification runs in this
          browser against the Solana RPC you choose.
        </p>

        <section
          style={{
            background: '#fff',
            borderRadius: 20,
            padding: 20,
            marginBottom: 16,
            boxShadow: '0 1px 0 rgba(24,24,27,0.04)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 13, color: MUTED }}>Cycle</div>
              <div style={{ fontSize: 20, fontWeight: 650 }}>
                {statement ? `${statement.cycleDay} · revision ${statement.revision}` : 'Load a statement'}
              </div>
            </div>
            <div
              style={{
                alignSelf: 'center',
                background: LILAC,
                borderRadius: 999,
                padding: '8px 12px',
                color: status.tone,
                fontWeight: 650,
                fontSize: 14,
              }}
            >
              {status.title}
            </div>
          </div>
          <p style={{ color: MUTED, fontSize: 14, lineHeight: 1.5, marginTop: 12 }}>{status.detail}</p>
          {result?.reasons?.length ? (
            <ul style={{ margin: '8px 0 0', paddingLeft: 18, color: MUTED, fontSize: 13 }}>
              {result.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          ) : null}
        </section>

        {statement ? (
          <section style={{ background: '#fff', borderRadius: 20, padding: 8, marginBottom: 16 }}>
            {rows.map(([label, units]) => (
              <div
                key={label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 16,
                  padding: '14px 16px',
                  borderBottom: '1px solid #F1EFF7',
                }}
              >
                <span style={{ color: MUTED }}>{label}</span>
                <strong>{unitsToUsdc(units)} USDC</strong>
              </div>
            ))}
            <p style={{ color: MUTED, fontSize: 12, lineHeight: 1.5, padding: '12px 16px 16px' }}>
              Unused capital is committed minus deployed. Provider earnings are the existing 40% share of
              vault-attributable realised margin, pro-rata to deployed capital. Closing capital is opening
              capital plus provider earnings, minus withdrawals. These figures are the published statement,
              not a proof of reserves or bank settlement.
            </p>
          </section>
        ) : null}

        {statement && previousEarnings != null ? (
          <section style={{ background: '#fff', borderRadius: 20, padding: 20, marginBottom: 16 }}>
            <div style={{ fontSize: 13, color: MUTED, marginBottom: 8 }}>Change from previous statement</div>
            <p style={{ margin: '0 0 12px', fontSize: 14, lineHeight: 1.5 }}>
              This correction updates provider earnings. The change is already included in the earnings and
              closing capital above. It is not an extra payment on top of those amounts.
            </p>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
              <span style={{ color: MUTED }}>Previous earnings</span>
              <strong>{unitsToUsdc(previousEarnings)} USDC</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
              <span style={{ color: MUTED }}>Revised earnings</span>
              <strong>{unitsToUsdc(statement.contractualShareUnits)} USDC</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
              <span style={{ color: MUTED }}>Change from previous statement</span>
              <strong>{unitsToUsdc(statement.adjustmentsUnits)} USDC</strong>
            </div>
          </section>
        ) : null}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <button type="button" onClick={() => void verify()} disabled={busy || !bundleText.trim()} style={buttonStyle(true)}>
            {busy ? 'Verifying…' : 'Verify independently'}
          </button>
          {bundle?.explorerUrl || result?.explorerUrl ? (
            <a
              href={String(result?.explorerUrl || bundle?.explorerUrl)}
              target="_blank"
              rel="noreferrer"
              style={{ ...buttonStyle(false), textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}
            >
              View Solana transaction
            </a>
          ) : null}
          <button type="button" onClick={downloadBundle} disabled={!bundleText.trim()} style={buttonStyle(false)}>
            Download verification bundle
          </button>
          <button type="button" onClick={() => setHistoryOpen((open) => !open)} style={buttonStyle(false)}>
            View revision history
          </button>
        </div>

        {historyOpen ? (
          <section style={{ background: '#fff', borderRadius: 20, padding: 16, marginBottom: 16 }}>
            <h2 style={{ fontSize: 16, marginBottom: 8 }}>Revision history discovered on Solana</h2>
            {result?.discovered?.length ? (
              result.discovered
                .slice()
                .sort((a, b) => a.revision - b.revision)
                .map((row) => (
                  <div key={`${row.revision}-${row.signature}`} style={{ fontSize: 13, marginBottom: 8 }}>
                    Revision {row.revision}: {row.merkleRoot.slice(0, 12)}…{' '}
                    <a
                      href={`https://explorer.solana.com/tx/${row.signature}?cluster=${network === 'mainnet-beta' ? '' : network}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: CHARCOAL }}
                    >
                      transaction
                    </a>
                  </div>
                ))
            ) : (
              <p style={{ color: MUTED, fontSize: 14, margin: 0 }}>
                Verify independently to discover revisions from Solana. This page does
                not treat PAGA’s revision list as chain history.
              </p>
            )}
          </section>
        ) : null}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <button type="button" onClick={() => void loadSample('partial-r1')} style={buttonStyle(false)}>
            Load demo statement
          </button>
          <button type="button" onClick={() => void loadSample('partial-r2')} style={buttonStyle(false)}>
            Load corrected statement
          </button>
          <button type="button" onClick={() => void loadSample('idle-r1')} style={buttonStyle(false)}>
            Load another provider’s statement
          </button>
          <button type="button" onClick={tamperClosing} disabled={!statement} style={buttonStyle(false)}>
            Change closing balance by 1 micro-USDC
          </button>
        </div>

        {error ? <p style={{ color: '#B42318' }}>{error}</p> : null}

        <details style={{ background: '#fff', borderRadius: 20, padding: 16 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 650 }}>Advanced diagnostics</summary>
          <div style={{ display: 'grid', gap: 12, marginTop: 14 }}>
            <label style={labelStyle}>
              Independent Solana RPC
              <input value={rpcUrl} onChange={(e) => setRpcUrl(e.target.value)} style={inputStyle} />
            </label>
            <label style={labelStyle}>
              Expected publishing authority
              <input value={publisher} onChange={(e) => setPublisher(e.target.value)} style={inputStyle} />
            </label>
            <label style={labelStyle}>
              Expected network
              <select value={network} onChange={(e) => setNetwork(e.target.value)} style={inputStyle}>
                <option value="devnet">devnet</option>
                <option value="testnet">testnet</option>
                <option value="mainnet-beta">mainnet-beta</option>
              </select>
            </label>
            <label style={labelStyle}>
              Provider-retained binding secret
              <input
                value={bindingSecret}
                onChange={(e) => setBindingSecret(e.target.value)}
                placeholder="64 hex characters retained before settlement"
                style={inputStyle}
              />
            </label>
            <label style={labelStyle}>
              Verification bundle JSON
              <textarea
                value={bundleText}
                onChange={(e) => setBundleText(e.target.value)}
                rows={12}
                style={{ ...inputStyle, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}
              />
            </label>
            {bundle ? (
              <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, color: MUTED, margin: 0 }}>
                {JSON.stringify(
                  {
                    publisher: bundle.publisher,
                    merkleRoot: bundle.merkleRoot,
                    previousRoot: bundle.previousRoot,
                    merklePath: bundle.merklePath,
                    blindingHex: bundle.blindingHex,
                    signature: bundle.signature,
                  },
                  null,
                  2
                )}
              </pre>
            ) : null}
          </div>
        </details>
      </div>
    </main>
  )
}

function buttonStyle(primary: boolean): CSSProperties {
  return {
    padding: '11px 14px',
    borderRadius: 12,
    border: primary ? '1px solid #18181B' : '1px solid #DDD8EA',
    background: primary ? '#18181B' : '#fff',
    color: primary ? '#fff' : '#18181B',
    cursor: 'pointer',
    fontSize: 14,
  }
}

const labelStyle: CSSProperties = {
  display: 'grid',
  gap: 6,
  fontSize: 13,
  color: '#5B5670',
}

const inputStyle: CSSProperties = {
  padding: 10,
  borderRadius: 10,
  border: '1px solid #DDD8EA',
  color: '#18181B',
  background: '#fff',
}
