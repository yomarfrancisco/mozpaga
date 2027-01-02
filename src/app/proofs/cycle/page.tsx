'use client'

import { useMemo, useState } from 'react'
import { verifyCycleBundleInBrowser, type BrowserVerifyResult } from '@/lib/vault/cycleVerifyBrowser'

export default function CycleProofPage() {
  const [bundleText, setBundleText] = useState('')
  const [laterText, setLaterText] = useState('')
  const [rpcUrl, setRpcUrl] = useState('https://api.devnet.solana.com')
  const [publisher, setPublisher] = useState('')
  const [network, setNetwork] = useState('devnet')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<BrowserVerifyResult | null>(null)
  const [error, setError] = useState('')

  const parsed = useMemo(() => {
    try {
      return bundleText.trim() ? (JSON.parse(bundleText) as Record<string, unknown>) : null
    } catch {
      return null
    }
  }, [bundleText])

  async function loadSample() {
    setError('')
    try {
      const [bundleRes, pubRes] = await Promise.all([
        fetch('/cycle-commitment/provider-partial-proof-r1.json', { cache: 'no-store' }),
        fetch('/cycle-commitment/publisher-public.json', { cache: 'no-store' }),
      ])
      if (!bundleRes.ok) throw new Error('Sample bundle is not published in this deployment yet')
      const bundle = await bundleRes.json()
      setBundleText(JSON.stringify(bundle, null, 2))
      if (pubRes.ok) {
        const pub = (await pubRes.json()) as { publisher?: string; rpcUrl?: string; network?: string }
        if (pub.publisher) setPublisher(pub.publisher)
        if (pub.rpcUrl) setRpcUrl(pub.rpcUrl)
        if (pub.network) setNetwork(pub.network)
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
      const bundle = JSON.parse(bundleText) as Record<string, unknown>
      const laterBundle = laterText.trim() ? (JSON.parse(laterText) as Record<string, unknown>) : null
      const expectedPublisher = publisher.trim() || String(bundle.publisher || '')
      const out = await verifyCycleBundleInBrowser({
        bundle,
        rpcUrl: rpcUrl.trim(),
        expectedPublisher,
        expectedNetwork: network,
        laterBundle,
      })
      setResult(out)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main
      style={{
        maxWidth: 760,
        width: '100%',
        margin: '0 auto',
        padding: '40px 16px 96px',
        fontFamily: 'system-ui, sans-serif',
        color: '#111',
        boxSizing: 'border-box',
      }}
    >
      <p style={{ marginBottom: 8 }}>
        <a href="/proofs" style={{ color: '#06c', fontSize: 13 }}>
          PAGA proofs
        </a>
      </p>
      <h1 style={{ fontSize: 22, marginBottom: 8 }}>Cycle statement verification</h1>
      <p style={{ color: '#555', fontSize: 14, lineHeight: 1.5 }}>
        Paste a provider verification bundle and check it against a Solana RPC you choose. This page
        does not ask PAGA whether the statement is valid. Download the same bundle from{' '}
        <code>get_cycle_statement_proof</code> after pairing.
      </p>
      <div style={{ display: 'grid', gap: 12, marginTop: 20 }}>
        <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>
          Independent Solana RPC
          <input
            value={rpcUrl}
            onChange={(e) => setRpcUrl(e.target.value)}
            style={{ padding: 10, borderRadius: 8, border: '1px solid #ccc' }}
          />
        </label>
        <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>
          Expected publishing authority
          <input
            value={publisher}
            onChange={(e) => setPublisher(e.target.value)}
            placeholder="Base58 public key"
            style={{ padding: 10, borderRadius: 8, border: '1px solid #ccc' }}
          />
        </label>
        <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>
          Expected network
          <select
            value={network}
            onChange={(e) => setNetwork(e.target.value)}
            style={{ padding: 10, borderRadius: 8, border: '1px solid #ccc' }}
          >
            <option value="devnet">devnet</option>
            <option value="testnet">testnet</option>
            <option value="mainnet-beta">mainnet-beta</option>
          </select>
        </label>
        <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>
          Verification bundle JSON
          <textarea
            value={bundleText}
            onChange={(e) => setBundleText(e.target.value)}
            rows={14}
            style={{
              padding: 10,
              borderRadius: 8,
              border: '1px solid #ccc',
              fontFamily: 'ui-monospace, Menlo, monospace',
              fontSize: 12,
            }}
          />
        </label>
        <label style={{ display: 'grid', gap: 6, fontSize: 13 }}>
          Optional later revision bundle, to mark a historical statement superseded
          <textarea
            value={laterText}
            onChange={(e) => setLaterText(e.target.value)}
            rows={6}
            style={{
              padding: 10,
              borderRadius: 8,
              border: '1px solid #ccc',
              fontFamily: 'ui-monospace, Menlo, monospace',
              fontSize: 12,
            }}
          />
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => void verify()}
            disabled={busy || !bundleText.trim()}
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid #111',
              background: '#111',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            {busy ? 'Verifying…' : 'Verify independently'}
          </button>
          <button
            type="button"
            onClick={() => void loadSample()}
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              border: '1px solid #111',
              background: '#fff',
              cursor: 'pointer',
            }}
          >
            Load demo sample
          </button>
          {parsed?.explorerUrl ? (
            <a
              href={String(parsed.explorerUrl)}
              target="_blank"
              rel="noreferrer"
              style={{ alignSelf: 'center', fontSize: 13, color: '#06c' }}
            >
              Transaction explorer
            </a>
          ) : null}
        </div>
        {error ? <p style={{ color: '#b00020' }}>{error}</p> : null}
        {result ? (
          <section style={{ border: '1px solid #e6e6e6', borderRadius: 12, padding: 16 }}>
            <h2 style={{ fontSize: 15, margin: '0 0 8px' }}>Result: {result.status}</h2>
            {result.reasons.length ? (
              <ul>
                {result.reasons.map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            ) : (
              <p style={{ margin: 0 }}>The reconstructed commitment matches the finalised Solana memo.</p>
            )}
            {result.explorerUrl ? (
              <p>
                <a href={result.explorerUrl} target="_blank" rel="noreferrer" style={{ color: '#06c' }}>
                  Open transaction
                </a>
              </p>
            ) : null}
          </section>
        ) : null}
      </div>
    </main>
  )
}
