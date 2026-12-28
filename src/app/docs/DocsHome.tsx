'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import { agentIntegrationPrompt } from '@/lib/docs/agentIntegrationPrompt'
import { formatZar, sandboxExpectedResults } from '@/lib/docs/sandboxExpected'
import styles from './docsV2.module.css'

const AGENTS = ['Cursor', 'Claude Code', 'Codex', 'Other'] as const

export function DocsHome() {
  const expected = useMemo(() => sandboxExpectedResults(), [])
  const [agent, setAgent] = useState<(typeof AGENTS)[number]>('Cursor')
  const [withEvidence, setWithEvidence] = useState(true)
  const [copied, setCopied] = useState(false)
  const prompt = agentIntegrationPrompt(agent === 'Other' ? 'any MCP-capable coding agent' : agent)
  const north = withEvidence ? expected.northAfterEvidenceZar : expected.northWithoutEvidenceZar
  const south = withEvidence ? expected.southAfterEvidenceZar : expected.southWithoutEvidenceZar

  async function copyPrompt() {
    await navigator.clipboard.writeText(prompt)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1400)
  }

  return (
    <div className={styles.home}>
      <section className={styles.heroPhoto}>
        <img src="/assets/tsdeck/videos/cover-coastline-poster.jpg" alt="Mozambique coastline on the PAGA corridor" />
        <div className={styles.heroShade} />
        <p className={styles.livePill}>
          <span /> Live on Mozambique–South Africa
        </p>
        <h1>Build with PAGA</h1>
      </section>

      <p className={styles.intro}>
        PAGA routes cross-border payments through banks with hidden and shifting dollar liquidity.
        Monitor payments, verify settlement and allocate USDC through REST and MCP.
      </p>
      <p className={styles.perf}>
        US$1.5m settled on US$10k of working float · Aug–Nov 2026. Reported commercial operations, not a
        live figure.
      </p>

      <div className={styles.heroGrid}>
        <section className={styles.promptCard} aria-labelledby="home-agent-prompt">
          <h2 id="home-agent-prompt">Give this to your coding agent</h2>
          <div className={styles.agentTabs}>
            {AGENTS.map((item) => (
              <button
                key={item}
                type="button"
                className={agent === item ? styles.active : undefined}
                onClick={() => setAgent(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <pre className={styles.promptBody}>{prompt}</pre>
          <div className={styles.promptFoot}>
            <span>No account, no key, no funds. Paste into Agent chat.</span>
            <button type="button" className={styles.copyLilac} onClick={copyPrompt}>
              {copied ? 'Copied' : 'Copy prompt'}
            </button>
          </div>
        </section>

        <section className={styles.replayCard} aria-labelledby="home-replay">
          <div className={styles.replayHead}>
            <h2 id="home-replay">Adaptive routing, replayed</h2>
            <span className={styles.synth}>Synthetic replay</span>
          </div>
          <p className={styles.bigPct}>
            {expected.redirectedPct}%
            <span>of the outstanding payment redirected</span>
          </p>
          <p className={styles.lede}>
            {formatZar(expected.fundedZar)} funded · {formatZar(expected.settledZar)} settled ·{' '}
            {formatZar(expected.outstandingZar)} outstanding
          </p>
          <div className={styles.routePills}>
            <div className={styles.north}>
              <small>NORTH</small>
              <strong>{formatZar(north)}</strong>
            </div>
            <div>
              <small>SOUTH</small>
              <strong>{formatZar(south)}</strong>
            </div>
          </div>
          <div className={styles.toggleRow}>
            <button
              type="button"
              className={!withEvidence ? styles.active : undefined}
              onClick={() => setWithEvidence(false)}
            >
              Without new evidence
            </button>
            <button
              type="button"
              className={withEvidence ? styles.active : undefined}
              onClick={() => setWithEvidence(true)}
            >
              With new evidence
            </button>
          </div>
          <table className={styles.compare}>
            <thead>
              <tr>
                <th>Outstanding {formatZar(expected.outstandingZar)}</th>
                <th>North</th>
                <th>South</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Without new evidence</td>
                <td>{formatZar(expected.northWithoutEvidenceZar)}</td>
                <td>{formatZar(expected.southWithoutEvidenceZar)}</td>
              </tr>
              <tr>
                <td>With new evidence</td>
                <td>{formatZar(expected.northAfterEvidenceZar)}</td>
                <td>{formatZar(expected.southAfterEvidenceZar)}</td>
              </tr>
              <tr>
                <td>Change</td>
                <td>
                  {formatZar(expected.northAfterEvidenceZar - expected.northWithoutEvidenceZar)}
                </td>
                <td>
                  {formatZar(expected.southAfterEvidenceZar - expected.southWithoutEvidenceZar)}
                </td>
              </tr>
            </tbody>
          </table>
          <div className={styles.replayFoot}>
            <code>GET /api/sandbox/scenario</code>
            <Link href="/docs/guides/routing-replay">Step through the replay →</Link>
          </div>
        </section>
      </div>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>What do you want to do?</h2>
          <Link href="/docs/quickstart/sandbox" className={styles.sectionLink}>
            Try the sandbox →
          </Link>
        </div>
        <div className={styles.taskGrid}>
          <Link href="/docs/guides/monitor-settlement" className={styles.taskCard}>
            <strong>Monitor a payment</strong>
            <span>Follow a funded payment from acceptance to its last part.</span>
            <code>get_payments get_events</code>
          </Link>
          <Link href="/docs/concepts/proof-of-payment" className={styles.taskCard}>
            <strong>Verify settlement</strong>
            <span>Read the published proof for each paid part.</span>
            <code>get_proof /v/{'{id}'}</code>
          </Link>
          <Link href="/docs/guides/routing-replay" className={styles.taskCard}>
            <strong>Explore adaptive routing</strong>
            <span>See how new bank evidence changes the next allocation.</span>
            <code>/api/sandbox/scenario</code>
          </Link>
          <Link href="/docs/quickstart/cursor" className={styles.taskCard}>
            <strong>Build with an AI agent</strong>
            <span>One prompt for Cursor, Claude Code or Codex.</span>
            <code>/api/paga/mcp</code>
          </Link>
          <Link href="/docs/vault-and-capital" className={styles.taskCard}>
            <strong>Allocate USDC</strong>
            <span>Supply residual settlement capital under an owner’s mandate.</span>
            <code>get_capacity get_cycle_risk</code>
          </Link>
          <Link href="/docs/quickstart/rest" className={styles.taskCard}>
            <strong>Go to production</strong>
            <span>Pair from the app. Same payloads as the sandbox.</span>
            <code>/api/paga/pair</code>
          </Link>
        </div>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h2>Three systems, one settlement</h2>
          <Link href="/docs/concepts/how-settlement-works" className={styles.sectionLink}>
            How settlement works →
          </Link>
        </div>
        <div className={styles.systemGrid}>
          <article className={styles.systemLilac}>
            <b>1</b>
            <strong>Bayesian router</strong>
            <span>Learns each route’s capacity from every settlement.</span>
          </article>
          <article className={styles.systemMint}>
            <b>2</b>
            <strong>SAC controller</strong>
            <span>Rebalances float across cycles to protect tomorrow’s throughput.</span>
          </article>
          <article
            className={styles.systemPhoto}
            style={{ backgroundImage: 'url(/assets/tsdeck/videos/tile-maputo-tall-poster.jpg)' }}
          >
            <b>3</b>
            <strong>LLM bank liaisons</strong>
            <span>Send EFT instructions without bank APIs. Bank evidence settles.</span>
          </article>
        </div>
      </section>
    </div>
  )
}
