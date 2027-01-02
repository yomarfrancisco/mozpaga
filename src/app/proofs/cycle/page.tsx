'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  verifyCycleBundleInBrowser,
  type BrowserVerifyResult,
} from '@/lib/vault/cycleVerifyBrowser'
import {
  explorerUrlForCheckedTx,
  PAGA_PUBLISHED_PUBLISHER,
  resolveExpectedPublisher,
} from '@/lib/vault/cycleVerifyTrust'
import styles from '../proofs.module.css'

type Statement = Record<string, string | number>
type DemoKind = 'partial-r1' | 'partial-r2'

const DEMO_FILES: Record<DemoKind, { bundle: string; binding: string }> = {
  'partial-r1': {
    bundle: '/cycle-commitment/provider-partial-proof-r1.json',
    binding: '/cycle-commitment/provider-partial-binding.json',
  },
  'partial-r2': {
    bundle: '/cycle-commitment/provider-partial-proof-r2.json',
    binding: '/cycle-commitment/provider-partial-binding.json',
  },
}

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

function statusCopy(
  result: BrowserVerifyResult | null,
  busy: boolean,
  loading: boolean,
): { title: string; detail: string; tone: string } {
  if (loading) {
    return {
      title: 'Loading statement',
      detail: 'Opening the synthetic demonstration statement.',
      tone: '#5B4BC4',
    }
  }
  if (busy) {
    return {
      title: 'Checking Solana',
      detail: 'This browser is querying the selected Solana RPC. The result is not taken from PAGA.',
      tone: '#5B4BC4',
    }
  }
  if (!result) {
    return {
      title: 'Not yet checked',
      detail: 'Verify this statement against Solana. This page does not ask PAGA whether its own statement is valid.',
      tone: '#5B5670',
    }
  }
  if (result.status === 'current') {
    return {
      title: 'Valid and current',
      detail:
        'This statement matches the published commitment, belongs to the retained provider binding, and no later correction was found in the checked chain history.',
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
  const [publishedAuthority, setPublishedAuthority] = useState(PAGA_PUBLISHED_PUBLISHER)
  const [network, setNetwork] = useState('devnet')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<BrowserVerifyResult | null>(null)
  const [error, setError] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [demo, setDemo] = useState(false)
  const [tampered, setTampered] = useState(false)
  const [activeKind, setActiveKind] = useState<DemoKind | null>(null)

  const bundle = useMemo(() => {
    try {
      return bundleText.trim() ? (JSON.parse(bundleText) as Record<string, unknown>) : null
    } catch {
      return null
    }
  }, [bundleText])
  const statement = (bundle?.statement || null) as Statement | null
  const status = statusCopy(result, busy, loading)

  const verifyBundle = useCallback(
    async (nextBundle: Record<string, unknown>, secret: string, rpc: string, pub: string, net: string) => {
      setBusy(true)
      setError('')
      setResult(null)
      try {
        const expectedPublisher = resolveExpectedPublisher(pub, publishedAuthority)
        if (!expectedPublisher) {
          const refused = {
            status: 'invalid' as const,
            reasons: ['a publishing key must be PAGA’s published key or one you enter'],
            explorerUrl: explorerUrlForCheckedTx(nextBundle.signature, net),
            binding: 'unchecked' as const,
            historyComplete: false,
            discovered: [],
          }
          setResult(refused)
          return refused
        }
        const out = await verifyCycleBundleInBrowser({
          bundle: nextBundle,
          rpcUrl: rpc.trim(),
          expectedPublisher,
          expectedNetwork: net,
          bindingSecretHex: secret.trim() || null,
        })
        setResult(out)
        return out
      } catch (err) {
        setResult({
          status: 'inconclusive',
          reasons: [err instanceof Error ? err.message : 'The Solana RPC could not be reached'],
          explorerUrl: explorerUrlForCheckedTx(nextBundle.signature, net),
          binding: 'unchecked',
          historyComplete: false,
          discovered: [],
        })
        return null
      } finally {
        setBusy(false)
      }
    },
    [publishedAuthority],
  )

  const loadDemo = useCallback(
    async (kind: DemoKind, verifyAfter = true) => {
      setLoading(true)
      setError('')
      setResult(null)
      setTampered(false)
      try {
        const files = DEMO_FILES[kind]
        const [bundleRes, pubRes, secretRes] = await Promise.all([
          fetch(files.bundle, { cache: 'no-store' }),
          fetch('/cycle-commitment/publisher-public.json', { cache: 'no-store' }),
          fetch(files.binding, { cache: 'no-store' }),
        ])
        if (!bundleRes.ok) throw new Error('The synthetic demonstration bundle is not available')
        const loaded = (await bundleRes.json()) as Record<string, unknown>
        const text = JSON.stringify(loaded, null, 2)
        setBundleText(text)
        setActiveKind(kind)
        let nextPub = publisher
        let nextRpc = rpcUrl
        let nextNet = network
        let nextSecret = bindingSecret
        if (pubRes.ok) {
          const pub = (await pubRes.json()) as { publisher?: string; rpcUrl?: string; network?: string }
          if (pub.publisher) {
            nextPub = pub.publisher
            setPublisher(pub.publisher)
          }
          if (pub.rpcUrl) {
            nextRpc = pub.rpcUrl
            setRpcUrl(pub.rpcUrl)
          }
          if (pub.network) {
            nextNet = pub.network
            setNetwork(pub.network)
          }
        }
        if (secretRes.ok) {
          const secret = (await secretRes.json()) as { bindingSecretHex?: string }
          if (secret.bindingSecretHex) {
            nextSecret = secret.bindingSecretHex
            setBindingSecret(secret.bindingSecretHex)
          }
        }
        setLoading(false)
        if (verifyAfter) {
          await verifyBundle(loaded, nextSecret, nextRpc, nextPub, nextNet)
        }
      } catch (err) {
        setLoading(false)
        setError(err instanceof Error ? err.message : 'Could not load the demonstration')
      }
    },
    [bindingSecret, network, publisher, rpcUrl, verifyBundle],
  )

  useEffect(() => {
    const isDemo = new URLSearchParams(window.location.search).get('demo') === 'true'
    setDemo(isDemo)
    void fetch('/cycle-commitment/publisher-public.json', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((pub: { publisher?: string } | null) => {
        if (pub?.publisher) setPublishedAuthority(pub.publisher)
      })
      .catch(() => undefined)
    if (isDemo) void loadDemo('partial-r2', true)
    // Demo auto-load runs once on entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function verifyCurrent() {
    if (!bundle) return
    await verifyBundle(bundle, bindingSecret, rpcUrl, publisher, network)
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

  async function tamperClosing() {
    if (!bundle || !statement) return
    const next = {
      ...bundle,
      statement: {
        ...statement,
        closingCapitalUnits: String(BigInt(String(statement.closingCapitalUnits || '0')) + BigInt(1)),
      },
    }
    setBundleText(JSON.stringify(next, null, 2))
    setTampered(true)
    setResult(null)
    await verifyBundle(next, bindingSecret, rpcUrl, publisher, network)
  }

  const previousEarnings =
    statement && Number(statement.revision) > 1
      ? (
          BigInt(String(statement.contractualShareUnits || '0')) -
          BigInt(String(statement.adjustmentsUnits || '0'))
        ).toString()
      : null

  const leadFigures = statement
    ? [
        ['Capital committed', statement.committedUnits],
        ['Capital deployed', statement.deployedUnits],
        ['Capital unused', unusedUnits(statement)],
        ['Capital returned', statement.capitalReturnedUnits],
        ['Realised margin', statement.realisedMarginUnits],
        ['Provider earnings', statement.contractualShareUnits],
      ]
    : []

  const explorer =
    (typeof result?.explorerUrl === 'string' && result.explorerUrl) ||
    explorerUrlForCheckedTx(bundle?.signature, network) ||
    ''

  return (
    <main className={`${styles.page} ${styles.lilacPage}`}>
      <div className={styles.wrap}>
        <div className={styles.kicker}>
          <a className={styles.brand} href="/proofs">
            PAGA proofs
          </a>
          <div className={styles.navLinks}>
            <a href="https://docs.mozpaga.xyz/concepts/cycle-statement-verification">Verification guide</a>
            <a href="https://docs.mozpaga.xyz/concepts/cycle-statement-trust">Trust boundaries</a>
          </div>
        </div>

        <h1 className={styles.heroTitle}>Cycle statement</h1>
        <p className={styles.lead}>
          What happened to this provider’s capital in one settlement cycle. Verification runs in this
          browser against Solana.
        </p>
        <div className={styles.banner}>Synthetic demonstration · Solana Devnet · not live provider capital</div>

        {!statement && !loading ? (
          <section className={`${styles.whiteCard}`} style={{ marginTop: 24 }}>
            <p className={styles.muted}>
              Open the public demonstration to inspect a populated synthetic statement, or load a
              verification bundle under advanced details.
            </p>
            <div className={styles.toolbar}>
              <a className={styles.button} href="/proofs/cycle?demo=true">
                Try verification
              </a>
            </div>
          </section>
        ) : null}

        {loading ? (
          <section className={styles.whiteCard} style={{ marginTop: 24 }}>
            <div className={styles.status} style={{ color: status.tone }}>
              {status.title}
            </div>
            <p className={styles.muted} style={{ marginTop: 12 }}>
              {status.detail}
            </p>
          </section>
        ) : null}

        {statement ? (
          <>
            <section className={styles.whiteCard} style={{ marginTop: 24 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div>
                  <div className={styles.muted}>Cycle</div>
                  <div style={{ fontSize: 22, fontWeight: 650, letterSpacing: '-0.4px' }}>
                    {statement.cycleDay} · revision {statement.revision}
                    {tampered ? ' · altered' : ''}
                  </div>
                </div>
                <div className={styles.status} style={{ color: status.tone }}>
                  {status.title}
                </div>
              </div>
              <p className={styles.muted} style={{ marginTop: 12 }}>
                {status.detail}
              </p>
              {result?.reasons?.length ? (
                <ul className={styles.muted} style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                  {result.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              ) : null}
            </section>

            <section className={styles.whiteCard} style={{ marginTop: 12 }}>
              <div className={styles.figures}>
                {leadFigures.map(([label, units]) => (
                  <div className={styles.figure} key={label}>
                    <small>{label}</small>
                    <strong>{unitsToUsdc(units)} USDC</strong>
                  </div>
                ))}
                <div className={`${styles.figure} ${styles.figureWide}`}>
                  <small>Closing capital</small>
                  <strong>{unitsToUsdc(statement.closingCapitalUnits)} USDC</strong>
                </div>
              </div>
              <p className={styles.muted} style={{ marginTop: 14 }}>
                Unused capital is committed minus deployed. Provider earnings are the existing 40% share
                of vault-attributable realised margin, pro-rata to deployed capital. Closing capital is
                opening capital plus provider earnings, minus withdrawals. These figures are the published
                statement. They are not proof of reserves or bank settlement.
              </p>
            </section>

            {previousEarnings != null ? (
              <section className={styles.whiteCard} style={{ marginTop: 12 }}>
                <div className={styles.muted}>Change from previous statement</div>
                <p className={styles.muted} style={{ marginTop: 8 }}>
                  This correction updates provider earnings. The change is already included in the
                  earnings and closing capital above. It is not an extra payment on top of those amounts.
                </p>
                <div className={styles.row}>
                  <span>Previous earnings</span>
                  <span>{unitsToUsdc(previousEarnings)} USDC</span>
                </div>
                <div className={styles.row}>
                  <span>Revised earnings</span>
                  <span>{unitsToUsdc(statement.contractualShareUnits)} USDC</span>
                </div>
                <div className={styles.row}>
                  <span>Change from previous statement</span>
                  <span>{unitsToUsdc(statement.adjustmentsUnits)} USDC</span>
                </div>
              </section>
            ) : null}

            {activeKind === 'partial-r1' && result?.status === 'superseded' ? (
              <section className={styles.whiteCard} style={{ marginTop: 12 }}>
                <div className={styles.muted}>Correction discovered on Solana</div>
                <p className={styles.muted} style={{ marginTop: 8 }}>
                  The original statement still verifies. The browser found a later revision from Solana,
                  without asking PAGA for a replacement file.
                </p>
                <div className={styles.toolbar}>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => void loadDemo('partial-r2', true)}
                  >
                    Open the corrected statement
                  </button>
                </div>
              </section>
            ) : null}
          </>
        ) : null}

        <section className={styles.whiteCard} style={{ marginTop: 12 }}>
          <div className={styles.muted} style={{ marginBottom: 12 }}>
            Demonstration sequence
          </div>
          <ol className={styles.steps}>
            <li>
              <button type="button" className={styles.step} onClick={() => void verifyCurrent()} disabled={!bundle || busy}>
                <span className={styles.stepNum}>1</span>
                <span>
                  <b>Verify independently against Solana</b>
                  <span>The browser checks the published commitment on the selected RPC.</span>
                </span>
              </button>
            </li>
            <li>
              <button type="button" className={styles.step} onClick={() => void tamperClosing()} disabled={!statement || busy}>
                <span className={styles.stepNum}>2</span>
                <span>
                  <b>Change the closing balance by 1 micro-USDC</b>
                  <span>A one-unit alteration should fail verification.</span>
                </span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className={styles.step}
                onClick={() => void loadDemo('partial-r2', true)}
                disabled={busy || loading}
              >
                <span className={styles.stepNum}>3</span>
                <span>
                  <b>Restore the authentic statement</b>
                  <span>Reload the published synthetic statement and check it again.</span>
                </span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className={styles.step}
                onClick={() => {
                  setHistoryOpen(true)
                  void loadDemo('partial-r1', true)
                }}
                disabled={busy || loading}
              >
                <span className={styles.stepNum}>4</span>
                <span>
                  <b>Inspect the original statement</b>
                  <span>The original still verifies, and the later correction is discovered from Solana.</span>
                </span>
              </button>
            </li>
          </ol>
        </section>

        <div className={styles.toolbar}>
          <button type="button" className={styles.button} onClick={() => void verifyCurrent()} disabled={busy || !bundle}>
            {busy ? 'Verifying…' : 'Verify independently'}
          </button>
          {explorer ? (
            <a className={styles.buttonSecondary} href={explorer} target="_blank" rel="noreferrer">
              View Solana transaction
            </a>
          ) : null}
          <button type="button" className={styles.buttonSecondary} onClick={downloadBundle} disabled={!bundleText.trim()}>
            Download verification bundle
          </button>
          <button type="button" className={styles.buttonSecondary} onClick={() => setHistoryOpen((open) => !open)}>
            View revision history
          </button>
        </div>

        {historyOpen ? (
          <section className={styles.whiteCard} style={{ marginTop: 12 }}>
            <h2 style={{ fontSize: 18, margin: '0 0 8px' }}>Revision history discovered on Solana</h2>
            {result?.discovered?.length ? (
              result.discovered
                .slice()
                .sort((a, b) => a.revision - b.revision)
                .map((row) => (
                  <div key={`${row.revision}-${row.signature}`} className={styles.muted} style={{ marginBottom: 8 }}>
                    Revision {row.revision}: {row.merkleRoot.slice(0, 12)}…{' '}
                    <a
                      className={styles.inlineLink}
                      href={`https://explorer.solana.com/tx/${row.signature}?cluster=${network === 'mainnet-beta' ? '' : network}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      transaction
                    </a>
                  </div>
                ))
            ) : (
              <p className={styles.muted}>
                Verify independently to discover revisions from Solana. This page does not treat PAGA’s
                revision list as chain history.
              </p>
            )}
          </section>
        ) : null}

        {error ? <p className={styles.error}>{error}</p> : null}

        <details className={styles.details}>
          <summary>Advanced details</summary>
          <div className={styles.fields}>
            <label>
              Independent Solana RPC
              <input value={rpcUrl} onChange={(e) => setRpcUrl(e.target.value)} />
            </label>
            <label>
              Expected publishing authority
              <input value={publisher} onChange={(e) => setPublisher(e.target.value)} />
            </label>
            <label>
              Expected network
              <select value={network} onChange={(e) => setNetwork(e.target.value)}>
                <option value="devnet">devnet</option>
                <option value="testnet">testnet</option>
                <option value="mainnet-beta">mainnet-beta</option>
              </select>
            </label>
            <label>
              Provider-retained binding secret
              <input
                value={bindingSecret}
                onChange={(e) => setBindingSecret(e.target.value)}
                placeholder="64 hex characters retained before settlement"
              />
            </label>
            <label>
              Verification bundle JSON
              <textarea
                value={bundleText}
                onChange={(e) => {
                  setBundleText(e.target.value)
                  setResult(null)
                  setTampered(false)
                }}
                rows={12}
                style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12 }}
              />
            </label>
            {bundle ? (
              <pre className={styles.pre}>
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
                  2,
                )}
              </pre>
            ) : null}
            <p className={styles.muted}>
              The demonstration binding secret is synthetic retention material for this public example.
              A real provider keeps that secret privately. Publishing authority here is the public
              Solana address only.
            </p>
            {demo ? (
              <p className={styles.muted}>
                Permanent demonstration:{' '}
                <a className={styles.inlineLink} href="/proofs/cycle?demo=true">
                  /proofs/cycle?demo=true
                </a>
              </p>
            ) : null}
          </div>
        </details>
      </div>
    </main>
  )
}
