'use client'

import { useCallback, useEffect, useState } from 'react'
import { formatSnapshotTime, formatUsdc, treasuryView } from '@/lib/vault/proofsTreasury'
import { ProofsChrome } from './proofsChrome'
import styles from './proofs.module.css'

type ProofPayload = {
  ok?: boolean
  treasury?: {
    usdcOnChain?: number | null
    solscanAccountUrl?: string
  }
  vaultBook?: {
    usedUsdc?: number
    liabilitiesUsdc?: number
  }
  atMs?: number
  error?: string
}

export default function ProofsPage() {
  const [data, setData] = useState<ProofPayload | null>(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const res = await fetch('/api/public/proofs', { cache: 'no-store' })
      const json = (await res.json()) as ProofPayload
      if (!res.ok || json.ok === false) {
        setData(null)
        setFailed(true)
      } else {
        setData(json)
      }
    } catch {
      setData(null)
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const view = failed
    ? { kind: 'error' as const }
    : data
      ? treasuryView({
          heldOnSolana: data.treasury?.usdcOnChain ?? null,
          outFundingPayments: data.vaultBook?.usedUsdc ?? null,
          owedToProviders: data.vaultBook?.liabilitiesUsdc ?? null,
        })
      : null
  const updated = formatSnapshotTime(data?.atMs)

  return (
    <main>
      <ProofsChrome>
        <h1 className={styles.title}>Proofs</h1>
        <p className={styles.lead}>Check PAGA for yourself.</p>

        <section className={styles.hero}>
          <h2>
            Change a balance by $0.000001.
            <br />
            See it caught.
          </h2>
          <p>A demo statement, published on Solana mainnet.</p>
          <a className={styles.try} href="/proofs/cycle?demo=true">
            Try it
          </a>
        </section>

        <a className={styles.payments} href="https://docs.mozpaga.xyz/concepts/proof-of-payment">
          <span>
            <b>Payments</b>
            <span>See that a payment arrived.</span>
          </span>
          <span className={styles.arrow} aria-hidden="true">
            →
          </span>
        </a>

        <section className={styles.treasury}>
          <div className={styles.treasuryHead}>
            <h2>Treasury</h2>
            {view?.kind === 'covered' ? <span className={`${styles.pill} ${styles.covered}`}>Covered</span> : null}
            {view?.kind === 'short' ? <span className={`${styles.pill} ${styles.short}`}>Short</span> : null}
          </div>

          {!view ? <p className={styles.note}>Loading…</p> : null}
          {view?.kind === 'error' ? <p className={styles.note}>Couldn’t load. Try again.</p> : null}
          {view?.kind === 'empty' ? <p className={styles.note}>No provider capital yet.</p> : null}
          {view?.kind === 'covered' || view?.kind === 'short' ? (
            <>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Provider capital</th>
                    <th>USDC</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th>Held on Solana</th>
                    <td>{formatUsdc(view.heldOnSolana)}</td>
                  </tr>
                  <tr>
                    <th>Out funding payments</th>
                    <td>{formatUsdc(view.outFundingPayments)}</td>
                  </tr>
                  <tr>
                    <th>Owed to providers</th>
                    <td>{formatUsdc(view.owedToProviders)}</td>
                  </tr>
                </tbody>
              </table>
            </>
          ) : null}

          {view && view.kind !== 'error' && updated ? (
            <p className={styles.note}>
              Updated {updated}.{' '}
              {data?.treasury?.solscanAccountUrl ? (
                <a href={data.treasury.solscanAccountUrl} target="_blank" rel="noreferrer">
                  View the wallet ↗
                </a>
              ) : null}
            </p>
          ) : null}
        </section>
      </ProofsChrome>
    </main>
  )
}
