'use client'

import { useCallback, useEffect, useState } from 'react'
import styles from './proofs.module.css'

type ProofPayload = {
  ok?: boolean
  reconciled?: boolean
  source?: string
  treasury?: {
    solanaAddress?: string
    usdcOnChain?: number | null
    solscanAccountUrl?: string
  }
  vaultBook?: {
    idleUsdc?: number
    offeredUsdc?: number
    usedUsdc?: number
    liabilitiesUsdc?: number
    gapUsdc?: number | null
  }
  reserves?: { zar?: number; mzn?: number }
  goal?: Record<string, unknown>
  lastCycle?: Record<string, unknown> | null
  atMs?: number
  error?: string
}

export default function ProofsPage() {
  const [data, setData] = useState<ProofPayload | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/public/proofs', { cache: 'no-store' })
      const json = (await res.json()) as ProofPayload
      if (!res.ok || json.ok === false) {
        setError(json.error || 'Failed to load')
        setData(null)
      } else {
        setData(json)
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load')
      setData(null)
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <div className={styles.kicker}>
          <a className={styles.brand} href="/">
            PAGA
          </a>
          <div className={styles.navLinks}>
            <a href="https://docs.mozpaga.xyz/concepts/proof-of-payment">Settlement proofs</a>
            <a href="/proofs/cycle?demo=true">Capital statements</a>
            <a href="https://docs.mozpaga.xyz">Docs</a>
          </div>
        </div>

        <h1 className={styles.heroTitle}>Proofs</h1>
        <p className={styles.lead}>
          Three public records, each answering a different question. None of them publishes account
          numbers, user identities, or a private provider statement.
        </p>

        <div className={styles.grid}>
          <article className={styles.card}>
            <h2>Payment settlement</h2>
            <p>
              A public proof shows whether a paid settlement part landed, and when. It establishes
              payment evidence for that part. It does not describe vault capital.
            </p>
            <a className={styles.cardCta} href="https://docs.mozpaga.xyz/concepts/proof-of-payment">
              How settlement proofs work
            </a>
          </article>
          <article className={styles.card}>
            <h2>Capital statements</h2>
            <p>
              A provider can check a closed-cycle statement against Solana without trusting this
              page. The public demonstration uses synthetic capital on Solana Devnet.
            </p>
            <a className={styles.cardCta} href="/proofs/cycle?demo=true">
              Try verification
            </a>
          </article>
          <article className={styles.card}>
            <h2>Treasury and aggregates</h2>
            <p>
              Live public totals compare treasury USDC on Solana with vault liabilities, desk
              reserves, and Goal metrics. These figures are aggregates, not individual accounts.
            </p>
            <a className={styles.cardCta} href="#treasury">
              View live aggregates
            </a>
          </article>
        </div>

        <section className={styles.section} id="treasury">
          <h2>Treasury transparency</h2>
          <p className={styles.muted}>
            Public aggregates only. Refresh to read the current treasury, vault book, and desk
            reserves.
          </p>
          <div className={styles.toolbar}>
            <button type="button" className={styles.button} onClick={() => void load()} disabled={busy}>
              {busy ? 'Loading…' : 'Refresh'}
            </button>
            <a className={styles.buttonSecondary} href="/api/public/proofs">
              Raw JSON
            </a>
          </div>
          {error ? <p className={styles.error}>{error}</p> : null}
          {data ? (
            <div className={styles.stack}>
              <section className={styles.panel}>
                <h3>Reconcile</h3>
                <Row
                  label="Status"
                  value={data.reconciled ? 'Matched (±0.01 USDC)' : 'Gap or on-chain unread'}
                />
                <Row label="Source" value={String(data.source || '—')} />
                <Row label="As of" value={data.atMs ? new Date(data.atMs).toISOString() : '—'} />
              </section>
              <section className={styles.panel}>
                <h3>Treasury (Solana USDC)</h3>
                <Row label="On-chain" value={fmt(data.treasury?.usdcOnChain)} />
                <Row label="Address" value={data.treasury?.solanaAddress || '—'} mono />
                {data.treasury?.solscanAccountUrl ? (
                  <p className={styles.muted} style={{ marginTop: 8 }}>
                    <a className={styles.inlineLink} href={data.treasury.solscanAccountUrl} target="_blank" rel="noreferrer">
                      View on Solscan
                    </a>
                  </p>
                ) : null}
              </section>
              <section className={styles.panel}>
                <h3>Vault book</h3>
                <Row label="Idle" value={fmt(data.vaultBook?.idleUsdc)} />
                <Row label="Offered" value={fmt(data.vaultBook?.offeredUsdc)} />
                <Row label="Used" value={fmt(data.vaultBook?.usedUsdc)} />
                <Row label="Liabilities" value={fmt(data.vaultBook?.liabilitiesUsdc)} />
                <Row label="Gap (chain − book)" value={fmt(data.vaultBook?.gapUsdc)} />
              </section>
              <section className={styles.panel}>
                <h3>Desk reserves</h3>
                <Row label="ZAR" value={fmt(data.reserves?.zar)} />
                <Row label="MZN" value={fmt(data.reserves?.mzn)} />
              </section>
              <section className={styles.panel}>
                <h3>Goal</h3>
                <pre className={styles.pre}>{JSON.stringify(data.goal || {}, null, 2)}</pre>
              </section>
              {data.lastCycle ? (
                <section className={styles.panel}>
                  <h3>Last cycle</h3>
                  <pre className={styles.pre}>{JSON.stringify(data.lastCycle, null, 2)}</pre>
                </section>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </main>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <span className={mono ? styles.mono : undefined}>{value}</span>
    </div>
  )
}

function fmt(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return '—'
  return String(n)
}
