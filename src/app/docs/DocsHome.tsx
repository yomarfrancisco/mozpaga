'use client'

import Link from 'next/link'
import { useState } from 'react'
import { DocsCodeBlock } from './DocsCodeBlock'
import styles from './docs.module.css'

const PAIR = `curl -sS -X POST https://www.mozpaga.xyz/api/paga/pair \\
  -H 'content-type: application/json' \\
  -d '{"code":"ABCD-EFGH","name":"Cursor"}'`

const RATES = `export PAGA_API_KEY='paga_…'
curl -sS -X POST https://www.mozpaga.xyz/api/desk/get_rates \\
  -H 'content-type: application/json' \\
  -H "authorization: Bearer $PAGA_API_KEY" \\
  -d '{}'`

const MCP = `POST https://www.mozpaga.xyz/api/paga/mcp
Authorization: Bearer $PAGA_API_KEY`

export function DocsHome() {
  const [tab, setTab] = useState<'rest' | 'mcp'>('rest')

  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        <div>
          <p className={styles.livePill}>
            <span /> Live on Mozambique–South Africa
          </p>
          <h1>Build agents and applications for cross-border settlement.</h1>
          <p className={styles.lede}>
            PAGA learns hidden bank liquidity from settlement outcomes, routes payments
            across competing banks, and sources additional capital through Solana when
            demand exceeds available float.
          </p>
          <p className={styles.lede}>
            One pairing gives your agent or backend live corridor rates and payment
            state, over MCP and REST. With the owner&apos;s mandate, it can allocate
            USDC into the vault. Agents cannot move customer payouts.
          </p>
          <div className={styles.heroActions}>
            <Link href="/docs/quickstart/cursor" className={styles.primaryBtn}>
              Connect an agent →
            </Link>
            <Link href="/docs/quickstart/rest" className={styles.secondaryBtn}>
              REST quickstart
            </Link>
          </div>
        </div>
        <div className={styles.heroExample}>
          <div className={styles.exampleTabs}>
            <button
              type="button"
              className={tab === 'rest' ? styles.tabActive : undefined}
              onClick={() => setTab('rest')}
            >
              REST
            </button>
            <button
              type="button"
              className={tab === 'mcp' ? styles.tabActive : undefined}
              onClick={() => setTab('mcp')}
            >
              MCP
            </button>
          </div>
          {tab === 'rest' ? (
            <DocsCodeBlock language="bash" code={`# 1. Pair once, with the code from the app\n${PAIR}\n\n# 2. Read live corridor rates\n${RATES}`} />
          ) : (
            <DocsCodeBlock language="http" code={MCP} />
          )}
        </div>
      </section>

      <section className={styles.entryGrid} aria-label="Start here">
        <Link href="/docs/quickstart/cursor" className={`${styles.entryCard} ${styles.entryLilac}`}>
          <span className={styles.entryIcons}>
            <img src="/assets/tsdeck/logos/logo-cursor.png" alt="" />
            <img src="/assets/tsdeck/logos/logo-claude.png" alt="" />
            <img src="/assets/tsdeck/logos/logo-openclaw.png" alt="" />
          </span>
          <strong>Connect an AI agent</strong>
          <span>Cursor, Claude Code, OpenClaw or any MCP client.</span>
        </Link>
        <Link href="/docs/quickstart/rest" className={`${styles.entryCard} ${styles.entryMint}`}>
          <span className={styles.entryGlyph}>{'{}'}</span>
          <strong>Integrate the REST API</strong>
          <span>Live rates, payment state and proof of payment.</span>
        </Link>
        <Link href="/docs/vault-and-capital" className={`${styles.entryCard} ${styles.entryPhoto}`}>
          <img src="/assets/tsdeck/images/card-vault-usdc.jpg" alt="" />
          <span className={styles.entryIcons}>
            <img src="/assets/tsdeck/logos/token-usdc.png" alt="" />
            <img src="/assets/tsdeck/logos/phantom.png" alt="" />
          </span>
          <strong>Supply settlement capital</strong>
          <span>Allocate USDC on Solana under an owner&apos;s mandate.</span>
        </Link>
        <Link href="/docs#how-settlement-works" className={`${styles.entryCard} ${styles.entryChart}`}>
          <span className={styles.bars} aria-hidden>
            <i /><i /><i /><i /><i />
          </span>
          <strong>Understand the engine</strong>
          <span>Bayesian routing, capital allocation and bank evidence.</span>
        </Link>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>One payment, end to end</p>
            <h2>From pay-in reference to proof of payment.</h2>
          </div>
          <Link href="/docs/payments-and-guarantees">Payments and guarantees →</Link>
        </div>
        <ol className={styles.steps}>
          <li>
            <b>1</b>
            <strong>Pay-in reference</strong>
            <span>The customer receives a reference and bank details.</span>
            <code>get_rates</code>
          </li>
          <li>
            <b>2</b>
            <strong>Meticais received</strong>
            <span>They pay the operator account with that reference.</span>
          </li>
          <li>
            <b>3</b>
            <strong>Converted</strong>
            <span>At the live sell quote. Fees are included in the rate.</span>
          </li>
          <li>
            <b>4</b>
            <strong>Paid out in parts</strong>
            <span>Split across bank windows and delivered.</span>
            <code>get_payments</code>
          </li>
          <li>
            <b>5</b>
            <strong>Proof of payment</strong>
            <span>A link anyone can verify.</span>
            <code>/v/{'{id}'}</code>
          </li>
        </ol>
        <p className={styles.note}>
          Timing depends on bank windows and calendars. Read `get_rates` and `get_payments` for the
          case at hand. Do not hard-code times.
        </p>
      </section>

      <section className={styles.section} id="how-settlement-works">
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>How settlement works</p>
            <h2>Every settlement teaches the router.</h2>
          </div>
        </div>
        <div className={styles.systemCards}>
          <article>
            <b>1</b>
            <strong>Bayesian router</strong>
            <span>Infers hidden bank capacity</span>
          </article>
          <article>
            <b>2</b>
            <strong>SAC controller</strong>
            <span>Allocates capital across cycles</span>
          </article>
          <article>
            <b>3</b>
            <strong>Bank-liaison agents</strong>
            <span>Instruct banks without APIs</span>
          </article>
          <a href="/assets/docs/paga-architecture.png">See the full diagram →</a>
        </div>
        <figure className={styles.diagram}>
          <img
            src="/assets/docs/paga-architecture.png"
            alt="How PAGA settles a payment: licensed FX operators submit funded payment obligations. The Bayesian router infers hidden bank capacity and allocates each payment across scored paths. Bank-liaison agents instruct 15 banks without APIs, and the beneficiary is paid. Authenticated bank evidence returns to the router. The SAC controller allocates proprietary float, with the Solana USDC vault as residual capital when demand exceeds float."
          />
        </figure>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>MCP or REST?</p>
            <h2>One pairing. Two ways in.</h2>
          </div>
          <Link href="/docs/pairing-and-scopes">Pairing and scopes →</Link>
        </div>
        <div className={styles.ways}>
          <article>
            <strong>MCP</strong>
            <p>For agent hosts that speak MCP: Cursor, OpenClaw, Claude Code.</p>
            <code>/api/paga/mcp</code>
          </article>
          <article>
            <strong>REST</strong>
            <p>For your own backend, scripts and ChatGPT Actions.</p>
            <code>/api/desk</code>
            <code>/api/vault/rest/v1</code>
          </article>
        </div>
        <p className={styles.note}>The same api_key works for both.</p>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>Get a key without a sales call</p>
            <h2>Pair once from the app.</h2>
          </div>
        </div>
        <ol className={styles.keySteps}>
          <li>
            Sign up at <a href="https://www.mozpaga.xyz">mozpaga.xyz</a>.
          </li>
          <li>
            Open Routing or Phantom, then the header spark, <strong>Connect Cursor</strong>,{' '}
            <strong>Copy prompt</strong>.
          </li>
          <li>
            Paste it into Cursor, or call <code>/api/paga/pair</code> with the code.
          </li>
          <li>
            Save the returned <code>api_key</code>.
          </li>
        </ol>
        <p className={styles.note}>Pairing codes expire in 15 minutes.</p>
      </section>

      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>Research</p>
            <h2>Settlement Under Hidden Liquidity</h2>
          </div>
        </div>
        <p className={styles.note}>
          <a href="https://zenodo.org/records/24773733">Settlement Under Hidden Liquidity</a> sets
          out the mathematics. The implementation is on{' '}
          <a href="https://github.com/yomarfrancisco/mozpaga">GitHub</a>.
        </p>
      </section>
    </div>
  )
}
