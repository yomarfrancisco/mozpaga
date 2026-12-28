'use client'

import { useMemo, useState } from 'react'
import { agentIntegrationPrompt } from '@/lib/docs/agentIntegrationPrompt'
import { formatZar, sandboxExpectedResults } from '@/lib/docs/sandboxExpected'
import styles from './docsV2.module.css'

const AGENTS = ['Cursor', 'Claude Code', 'Codex', 'Other'] as const

const RESOURCES = [
  ['/api/desk/openapi', 'Desk API description', 'https://www.mozpaga.xyz/api/desk/openapi'],
  ['/api/vault/rest/v1/openapi.json', 'Vault API description', 'https://www.mozpaga.xyz/api/vault/rest/v1/openapi.json'],
  ['/api/sandbox/scenario', 'Recorded routing replay', 'https://www.mozpaga.xyz/api/sandbox/scenario'],
  ['/api/paga/mcp', 'MCP for the product', 'https://www.mozpaga.xyz/api/paga/mcp'],
  ['/api/sandbox/mcp', 'MCP for synthetic testing', 'https://www.mozpaga.xyz/api/sandbox/mcp'],
  ['/llms.txt', 'Machine-readable docs index', 'https://docs.mozpaga.xyz/llms.txt'],
  ['/quickstart/sandbox.md', 'Sandbox quickstart Markdown', 'https://docs.mozpaga.xyz/quickstart/sandbox.md'],
] as const

export function DocsAgents() {
  const expected = useMemo(() => sandboxExpectedResults(), [])
  const [agent, setAgent] = useState<(typeof AGENTS)[number]>('Cursor')
  const [copied, setCopied] = useState('')
  const prompt = agentIntegrationPrompt(agent === 'Other' ? 'any MCP-capable coding agent' : agent)
  const expectedJson = JSON.stringify(
    {
      paymentReference: expected.paymentReference,
      fundedZar: expected.fundedZar,
      settledZar: expected.settledZar,
      outstandingZar: expected.outstandingZar,
      reallocatedZar: expected.reallocatedZar,
      publishedProof: expected.publishedProof,
    },
    null,
    2,
  )

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value)
    setCopied(label)
    window.setTimeout(() => setCopied(''), 1400)
  }

  return (
    <div className={styles.page}>
      <p className={styles.kicker}>For agents</p>
      <h1 className={styles.pageTitle}>Build with an AI agent</h1>
      <p className={styles.lede}>
        Copy one instruction. Your coding agent builds a working settlement monitor on the public
        sandbox, and you check its result.
      </p>

      <div className={styles.agentGrid}>
        <div>
          <section className={styles.chooseCard}>
            <p className={styles.stepLabel}>
              <span className={styles.stepNum}>1</span> Choose your agent
            </p>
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
          </section>

          <section className={styles.promptCard} style={{ marginTop: 12 }}>
            <p className={styles.stepLabel}>
              <span className={styles.stepNum}>2</span> Copy the integration prompt
            </p>
            <pre className={styles.promptBody}>{prompt}</pre>
            <div className={styles.promptFoot}>
              <span>No account, no key, no funds. Paste into Agent chat.</span>
              <button type="button" className={styles.copyLilac} onClick={() => copy('prompt', prompt)}>
                {copied === 'prompt' ? 'Copied' : 'Copy prompt'}
              </button>
            </div>
          </section>
        </div>

        <section className={styles.expectCard}>
          <p className={styles.stepLabel}>
            <span className={styles.stepNum}>3</span> Verify the result
          </p>
          <h2>A correct integration reports these values.</h2>
          <table className={styles.expectTable}>
            <tbody>
              <tr>
                <td>Payment reference</td>
                <td>{expected.paymentReference}</td>
              </tr>
              <tr>
                <td>Funded payment</td>
                <td>{formatZar(expected.fundedZar)}</td>
              </tr>
              <tr>
                <td>Settled</td>
                <td>{formatZar(expected.settledZar)}</td>
              </tr>
              <tr>
                <td>Outstanding</td>
                <td>{formatZar(expected.outstandingZar)}</td>
              </tr>
              <tr>
                <td>Reallocated following new evidence</td>
                <td>{formatZar(expected.reallocatedZar)}</td>
              </tr>
              <tr>
                <td>Published proof</td>
                <td>{expected.publishedProof}</td>
              </tr>
            </tbody>
          </table>
          <button
            type="button"
            className={styles.copyLilac}
            style={{ marginTop: 16 }}
            onClick={() => copy('json', expectedJson)}
          >
            {copied === 'json' ? 'Copied JSON' : 'Copy expected results'}
          </button>
        </section>
      </div>

      <section className={styles.section}>
        <h2>How an agent learns PAGA</h2>
        <div className={styles.learnGrid}>
          <article className={styles.learnCard}>
            <strong>1 Discover</strong>
            <span>Start at the sandbox quickstart and llms.txt.</span>
          </article>
          <article className={styles.learnCard}>
            <strong>2 Read</strong>
            <span>Every page is plain Markdown, including .md URLs.</span>
          </article>
          <article className={styles.learnCard}>
            <strong>3 Integrate</strong>
            <span>OpenAPI for REST, tools/list for MCP.</span>
          </article>
          <article className={styles.learnCard}>
            <strong>4 Test</strong>
            <span>The public sandbox and its recorded scenario.</span>
          </article>
          <article className={styles.learnCard}>
            <strong>5 Authorise</strong>
            <span>Production pairing and mandates need the owner.</span>
          </article>
        </div>
      </section>

      <section className={styles.split}>
        <div>
          <h2>Resources</h2>
          {RESOURCES.map(([path, label, href]) => (
            <a key={path} className={styles.resourceRow} href={href}>
              <code>{path}</code>
              <span>{label}</span>
            </a>
          ))}
        </div>
        <div className={styles.permCard}>
          <h2>What an agent can and cannot do</h2>
          <p>
            <strong>Sandbox:</strong> everything listed for the public key <code>sandbox_demo</code>.
            Synthetic data only. Nothing moves live money.
          </p>
          <p>
            <strong>Production reads:</strong> after the owner pairs from the app. Corridor reads use
            <code> corridor.read</code>.
          </p>
          <p>
            <strong>Vault writes:</strong> need an approved wallet, an active mandate and, where
            required, the owner’s signature.
          </p>
          <p>
            <strong>Customer payouts:</strong> never granted to agents.
          </p>
        </div>
      </section>
    </div>
  )
}
