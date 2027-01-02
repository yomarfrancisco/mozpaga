'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CYCLE_MAINNET_RPC,
  CYCLE_MAINNET_RPC_BACKUP,
  verifyCycleBundleInBrowser,
  type BrowserVerifyResult,
} from '@/lib/vault/cycleVerifyBrowser'
import {
  explorerUrlForCheckedTx,
  PAGA_PUBLISHED_PUBLISHER,
  resolveExpectedPublisher,
} from '@/lib/vault/cycleVerifyTrust'
import { ProofsChrome } from '../proofsChrome'
import styles from '../proofs.module.css'

type Statement = Record<string, string | number>
type DemoKind = 'partial-r1' | 'partial-r2'
type OwnError = 'proof' | 'secret' | null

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

function unitsToFixed(units: unknown, digits: number): string {
  try {
    const value = BigInt(String(units || '0'))
    const negative = value < BigInt(0)
    const abs = negative ? -value : value
    const scale = BigInt(1000000)
    const whole = abs / scale
    const frac = (abs % scale).toString().padStart(6, '0').slice(0, digits).padEnd(digits, '0')
    const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
    return `${negative ? '-' : ''}${grouped}.${frac}`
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

function cycleLabel(day: unknown): string {
  const raw = String(day || '')
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (!match) return raw
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date)
}

function readProof(text: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(text) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const bundle = parsed as Record<string, unknown>
    if (!bundle.statement || typeof bundle.statement !== 'object' || Array.isArray(bundle.statement)) {
      return null
    }
    return bundle
  } catch {
    return null
  }
}

function ResultIcon({ tone }: { tone: string }) {
  if (tone === 'ok') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    )
  }
  if (tone === 'warn') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    )
  }
  if (tone === 'bad-cross') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
        <path d="M7 7l10 10M17 7L7 17" />
      </svg>
    )
  }
  if (tone === 'wait') return null
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 7v7" />
      <path d="M12 17.5v.5" />
    </svg>
  )
}

function resultCopy(
  result: BrowserVerifyResult | null,
  busy: boolean,
  tampered: boolean,
): { title: string; detail: string; mark: string; tone: string } {
  if (busy) {
    return {
      title: 'Checking Solana',
      detail: 'It runs in your browser, not on PAGA.',
      mark: 'wait',
      tone: 'wait',
    }
  }
  if (!result) {
    return {
      title: 'Not checked yet',
      detail: 'It runs in your browser, not on PAGA.',
      mark: 'wait',
      tone: 'wait',
    }
  }
  if (result.status === 'current') {
    return { title: 'Matches Solana', detail: 'Nothing has changed.', mark: 'ok', tone: 'ok' }
  }
  if (result.status === 'superseded') {
    return {
      title: 'Replaced',
      detail: 'It’s genuine, but there’s a newer version.',
      mark: 'warn',
      tone: 'warn',
    }
  }
  if (result.status === 'conflict') {
    return {
      title: 'Two versions found',
      detail: 'PAGA published conflicting versions. Don’t rely on either.',
      mark: 'bang',
      tone: 'bad',
    }
  }
  if (result.status === 'inconclusive') {
    return {
      title: 'Couldn’t finish',
      detail: 'Solana didn’t return enough to be sure. Try again.',
      mark: 'bang',
      tone: 'mute',
    }
  }
  return {
    title: 'Doesn’t match Solana',
    detail: tampered ? 'One millionth of a dollar was enough.' : 'Something changed, or it isn’t yours.',
    mark: 'bad-cross',
    tone: 'bad',
  }
}

export default function CycleProofPage() {
  const cardRef = useRef<HTMLElement | null>(null)
  const [bundleText, setBundleText] = useState('')
  const [bindingSecret, setBindingSecret] = useState('')
  const [rpcUrl, setRpcUrl] = useState(CYCLE_MAINNET_RPC)
  const [rpcFallbackUrl, setRpcFallbackUrl] = useState(CYCLE_MAINNET_RPC_BACKUP)
  const [publisher, setPublisher] = useState('')
  const [publishedAuthority, setPublishedAuthority] = useState(PAGA_PUBLISHED_PUBLISHER)
  const [network, setNetwork] = useState('mainnet-beta')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<BrowserVerifyResult | null>(null)
  const [tampered, setTampered] = useState(false)
  const [activeKind, setActiveKind] = useState<DemoKind | null>(null)
  const [source, setSource] = useState<'demo' | 'own'>('demo')
  const [loadError, setLoadError] = useState(false)
  const [loadingDemo, setLoadingDemo] = useState(true)
  const [ownError, setOwnError] = useState<OwnError>(null)
  const [earlierOpen, setEarlierOpen] = useState(false)
  const [ownOpen, setOwnOpen] = useState(false)
  const [techOpen, setTechOpen] = useState(false)
  const [ownProof, setOwnProof] = useState('')
  const [ownSecret, setOwnSecret] = useState('')
  const [demoSignatures, setDemoSignatures] = useState<string[]>([])

  const bundle = useMemo(() => {
    try {
      return bundleText.trim() ? (JSON.parse(bundleText) as Record<string, unknown>) : null
    } catch {
      return null
    }
  }, [bundleText])
  const statement = (bundle?.statement && typeof bundle.statement === 'object'
    ? bundle.statement
    : null) as Statement | null
  const copy = resultCopy(result, busy, tampered)
  const explorer = explorerUrlForCheckedTx(bundle?.signature, network) || ''
  const isDemo = source === 'demo'

  const revealCard = useCallback(() => {
    requestAnimationFrame(() => {
      cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, [])

  const verifyBundle = useCallback(
    async (nextBundle: Record<string, unknown>, secret: string, rpc: string, pub: string, net: string) => {
      setBusy(true)
      setResult(null)
      try {
        const expectedPublisher = resolveExpectedPublisher(pub, publishedAuthority)
        if (!expectedPublisher) {
          setResult({
            status: 'invalid',
            reasons: ['a publishing key must be PAGA’s published key or one you enter'],
            explorerUrl: explorerUrlForCheckedTx(nextBundle.signature, net),
            binding: 'unchecked',
            historyComplete: false,
            discovered: [],
          })
          return
        }
        const chosen = rpc.trim()
        const out = await verifyCycleBundleInBrowser({
          bundle: nextBundle,
          rpcUrl: chosen,
          rpcFallbackUrl: chosen === CYCLE_MAINNET_RPC ? rpcFallbackUrl : null,
          expectedPublisher,
          expectedNetwork: net,
          bindingSecretHex: secret.trim() || null,
        })
        setResult(out)
      } catch (err) {
        setResult({
          status: 'inconclusive',
          reasons: [err instanceof Error ? err.message : 'The Solana RPC could not be reached'],
          explorerUrl: explorerUrlForCheckedTx(nextBundle.signature, net),
          binding: 'unchecked',
          historyComplete: false,
          discovered: [],
        })
      } finally {
        setBusy(false)
      }
    },
    [publishedAuthority],
  )

  const loadDemo = useCallback(
    async (kind: DemoKind, reveal = false) => {
      setLoadingDemo(true)
      setLoadError(false)
      setTampered(false)
      setResult(null)
      setOwnError(null)
      try {
        const files = DEMO_FILES[kind]
        const [bundleRes, pubRes, secretRes] = await Promise.all([
          fetch(files.bundle, { cache: 'no-store' }),
          fetch('/cycle-commitment/publisher-public.json', { cache: 'no-store' }),
          fetch(files.binding, { cache: 'no-store' }),
        ])
        if (!bundleRes.ok) throw new Error('demo bundle missing')
        const loaded = (await bundleRes.json()) as Record<string, unknown>
        if (!loaded.statement || typeof loaded.statement !== 'object') throw new Error('demo statement missing')
        setBundleText(JSON.stringify(loaded, null, 2))
        setActiveKind(kind)
        setSource('demo')
        if (typeof loaded.signature === 'string') {
          setDemoSignatures((current) =>
            current.includes(loaded.signature as string) ? current : [...current, loaded.signature as string],
          )
        }
        if (pubRes.ok) {
          const pub = (await pubRes.json()) as {
            publisher?: string
            rpcUrl?: string
            rpcFallbackUrl?: string
            network?: string
          }
          if (pub.publisher) {
            setPublishedAuthority(pub.publisher)
          }
          if (pub.rpcUrl) setRpcUrl(pub.rpcUrl)
          if (pub.rpcFallbackUrl) setRpcFallbackUrl(pub.rpcFallbackUrl)
          if (pub.network) setNetwork(pub.network)
        }
        if (secretRes.ok) {
          const secret = (await secretRes.json()) as { bindingSecretHex?: string }
          if (secret.bindingSecretHex) setBindingSecret(secret.bindingSecretHex)
        }
        if (reveal) revealCard()
      } catch {
        setBundleText('')
        setActiveKind(null)
        setLoadError(true)
      } finally {
        setLoadingDemo(false)
      }
    },
    [revealCard],
  )

  useEffect(() => {
    void loadDemo('partial-r2')
  }, [loadDemo])

  useEffect(() => {
    let cancelled = false
    void Promise.all(
      (Object.keys(DEMO_FILES) as DemoKind[]).map(async (kind) => {
        const res = await fetch(DEMO_FILES[kind].bundle, { cache: 'no-store' })
        if (!res.ok) return null
        const loaded = (await res.json()) as { signature?: string }
        return typeof loaded.signature === 'string' ? loaded.signature : null
      }),
    )
      .then((signatures) => {
        if (cancelled) return
        setDemoSignatures(signatures.filter((value): value is string => Boolean(value)))
      })
      .catch(() => {
        if (!cancelled) setDemoSignatures([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  async function checkCurrent() {
    if (!bundle) return
    await verifyBundle(bundle, bindingSecret, rpcUrl, publisher, network)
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
    await verifyBundle(next, bindingSecret, rpcUrl, publisher, network)
  }

  async function checkOwn() {
    const parsed = readProof(ownProof)
    if (!parsed) {
      setOwnError('proof')
      return
    }
    if (!ownSecret.trim()) {
      setOwnError('secret')
      return
    }
    const signature = typeof parsed.signature === 'string' ? parsed.signature : ''
    const pastedDemo = Boolean(signature && demoSignatures.includes(signature))
    setOwnError(null)
    setBundleText(JSON.stringify(parsed, null, 2))
    setBindingSecret(ownSecret)
    setTampered(false)
    setActiveKind(pastedDemo ? (parsed.revision === 1 || parsed.revision === '1' ? 'partial-r1' : 'partial-r2') : null)
    setSource(pastedDemo ? 'demo' : 'own')
    revealCard()
    await verifyBundle(parsed, ownSecret, rpcUrl, publisher, network)
    revealCard()
  }

  const viewingFirstVersion = isDemo && activeKind === 'partial-r1'
  const mainLabel = tampered
    ? 'Put it back'
    : result?.status === 'superseded' && viewingFirstVersion
      ? 'View the newer version'
      : isDemo && result?.status === 'current'
        ? 'Change it by $0.000001'
        : 'Check on Solana'

  async function onMain() {
    if (tampered) {
      await loadDemo(activeKind === 'partial-r1' ? 'partial-r1' : 'partial-r2')
      return
    }
    if (result?.status === 'superseded' && viewingFirstVersion) {
      await loadDemo('partial-r2', true)
      return
    }
    if (isDemo && result?.status === 'current') {
      await tamperClosing()
      return
    }
    await checkCurrent()
  }

  const showMainButton = !(source === 'own' && result && result.status !== 'inconclusive')

  return (
    <main>
      <ProofsChrome>
        <p className={styles.kicker}>
          <a href="/proofs">Proofs</a>
        </p>
        <h1 className={styles.title} style={{ paddingTop: 0 }}>
          Check a statement
        </h1>
        <p className={styles.lead}>Once it’s on Solana, any change shows.</p>

        {statement ? (
          <section className={styles.card} ref={cardRef}>
            <div className={styles.cardTop}>
              <span style={{ fontWeight: 600 }}>{cycleLabel(statement.cycleDay)}</span>
              {isDemo ? <span className={styles.demoPill}>Mainnet demo</span> : null}
            </div>
            <div className={styles.closeLabel}>Closing balance, USDC</div>
            <div className={styles.closeValue}>
              {unitsToFixed(statement.closingCapitalUnits, 6).slice(0, -2)}
              <span className={tampered ? styles.digit : undefined}>
                {unitsToFixed(statement.closingCapitalUnits, 6).slice(-2)}
              </span>
            </div>
            <table className={styles.lines}>
              <tbody>
                <tr>
                  <th>Supplied</th>
                  <td>{unitsToFixed(statement.committedUnits, 2)}</td>
                </tr>
                <tr>
                  <th>Used</th>
                  <td>{unitsToFixed(statement.deployedUnits, 2)}</td>
                </tr>
                <tr>
                  <th>Unused</th>
                  <td>{unitsToFixed(unusedUnits(statement), 2)}</td>
                </tr>
                <tr>
                  <th>Earned</th>
                  <td>+{unitsToFixed(statement.contractualShareUnits, 6)}</td>
                </tr>
              </tbody>
            </table>
            <div className={styles.result}>
              <span className={`${styles.icon} ${styles[copy.tone]}`}>
                <ResultIcon tone={copy.mark} />
              </span>
              <div>
                <b>{copy.title}</b>
                <span className={styles.resultText}>
                  {copy.detail}
                  {result?.status === 'current' && explorer ? (
                    <>
                      {' '}
                      <a className={styles.see} href={explorer} target="_blank" rel="noreferrer">
                        See it ↗
                      </a>
                    </>
                  ) : null}
                </span>
              </div>
            </div>
            {showMainButton ? (
              <button
                type="button"
                className={`${styles.mainBtn} ${tampered ? styles.lightBtn : ''}`}
                onClick={() => void onMain()}
                disabled={busy || !statement}
              >
                {busy ? 'Checking Solana' : mainLabel}
              </button>
            ) : null}
          </section>
        ) : loadError ? (
          <p className={styles.note}>
            Couldn’t load. Try again.{' '}
            <button
              type="button"
              className={styles.see}
              style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}
              onClick={() => void loadDemo('partial-r2')}
            >
              Try again
            </button>
          </p>
        ) : (
          <p className={styles.note}>{loadingDemo ? 'Loading…' : 'Couldn’t load. Try again.'}</p>
        )}

        <div className={styles.fold}>
          <div className={styles.foldItem}>
            <button type="button" className={styles.foldBtn} onClick={() => setEarlierOpen((open) => !open)} aria-expanded={earlierOpen}>
              <span>Earlier version</span>
              <span className={styles.plus}>{earlierOpen ? '–' : '+'}</span>
            </button>
            {earlierOpen ? (
              <div className={styles.foldBody}>
                <p>This statement was corrected once. Both versions stay on Solana.</p>
                <table className={styles.lines}>
                  <tbody>
                    <tr>
                      <th>First version, earned</th>
                      <td>17.142857</td>
                    </tr>
                    <tr>
                      <th>Correction</th>
                      <td>+3.428572</td>
                    </tr>
                    <tr>
                      <th>This version, earned</th>
                      <td>20.571429</td>
                    </tr>
                  </tbody>
                </table>
                <p>
                  <button
                    type="button"
                    className={styles.see}
                    style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}
                    onClick={() => void loadDemo('partial-r1', true)}
                  >
                    View the first version ↗
                  </button>
                </p>
              </div>
            ) : null}
          </div>

          <div className={styles.foldItem}>
            <button type="button" className={styles.foldBtn} onClick={() => setOwnOpen((open) => !open)} aria-expanded={ownOpen}>
              <span>Check your own</span>
              <span className={styles.plus}>{ownOpen ? '–' : '+'}</span>
            </button>
            {ownOpen ? (
              <div className={styles.foldBody}>
                <p>It’s checked in your browser. Nothing is sent to PAGA.</p>
                <label className={styles.field}>
                  Proof
                  <textarea
                    rows={6}
                    value={ownProof}
                    onChange={(e) => {
                      setOwnProof(e.target.value)
                      if (ownError === 'proof') setOwnError(null)
                    }}
                    placeholder="Paste the proof you downloaded"
                  />
                </label>
                {ownError === 'proof' ? <p className={styles.fieldError}>We couldn’t read that proof.</p> : null}
                <label className={styles.field}>
                  Your secret
                  <input
                    value={ownSecret}
                    onChange={(e) => {
                      setOwnSecret(e.target.value)
                      if (ownError === 'secret') setOwnError(null)
                    }}
                    placeholder="The one you saved before the cycle"
                  />
                </label>
                {ownError === 'secret' ? <p className={styles.fieldError}>Add your secret to finish the check.</p> : null}
                <button type="button" className={styles.mainBtn} onClick={() => void checkOwn()} disabled={busy}>
                  Check my statement
                </button>
              </div>
            ) : null}
          </div>

          <div className={styles.foldItem}>
            <button type="button" className={styles.foldBtn} onClick={() => setTechOpen((open) => !open)} aria-expanded={techOpen}>
              <span>Technical details</span>
              <span className={styles.plus}>{techOpen ? '–' : '+'}</span>
            </button>
            {techOpen ? (
              <div className={styles.foldBody}>
                <label className={styles.field}>
                  Solana RPC
                  <input value={rpcUrl} onChange={(e) => setRpcUrl(e.target.value)} />
                </label>
                <label className={styles.field}>
                  Publishing key
                  <input
                    value={publisher}
                    onChange={(e) => setPublisher(e.target.value)}
                    placeholder={publishedAuthority}
                  />
                </label>
                <label className={styles.field}>
                  Network
                  <select value={network} onChange={(e) => setNetwork(e.target.value)}>
                    <option value="devnet">devnet</option>
                    <option value="testnet">testnet</option>
                    <option value="mainnet-beta">mainnet-beta</option>
                  </select>
                </label>
                {explorer ? (
                  <p>
                    <a className={styles.see} href={explorer} target="_blank" rel="noreferrer">
                      See it ↗
                    </a>
                  </p>
                ) : null}
                {bundleText ? (
                  <p>
                    <button
                      type="button"
                      className={styles.see}
                      style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer', font: 'inherit' }}
                      onClick={() => {
                        const blob = new Blob([bundleText], { type: 'application/json' })
                        const url = URL.createObjectURL(blob)
                        const link = document.createElement('a')
                        link.href = url
                        link.download = `cycle-statement-${String(bundle?.cycleDay || 'bundle')}.json`
                        link.click()
                        URL.revokeObjectURL(url)
                      }}
                    >
                      Download
                    </button>
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <p className={styles.prove}>
          A match means the statement hasn’t changed. It doesn’t prove the amounts were right.{' '}
          <a href="https://docs.mozpaga.xyz/concepts/cycle-statement-verification#what-a-match-proves">
            What it proves
          </a>
        </p>
      </ProofsChrome>
    </main>
  )
}
