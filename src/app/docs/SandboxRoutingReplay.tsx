'use client'

import { useMemo, useState } from 'react'
import { sandboxRoutingScenario } from '@/lib/sandbox/scenario'
import { formatZar, sandboxExpectedResults } from '@/lib/docs/sandboxExpected'
import styles from './docsV2.module.css'

type Tab = 'Visual' | 'Request' | 'Response' | 'Why'

const LABELS = [
  'Accepted',
  'Initial split',
  'Partial settlement',
  'New evidence',
  'Reallocation',
  'Complete',
]

function stage(id: string) {
  return sandboxRoutingScenario.stages.find((row) => row.id === id)
}

export function SandboxRoutingReplay() {
  const expected = useMemo(() => sandboxExpectedResults(), [])
  const [index, setIndex] = useState(4)
  const [tab, setTab] = useState<Tab>('Visual')
  const [withEvidence, setWithEvidence] = useState(true)
  const current = sandboxRoutingScenario.stages[index]
  const initial = stage('initial_allocation')
  const initialAllocation =
    initial && 'allocation' in initial
      ? (initial.allocation as ReadonlyArray<{ route: string; amountZar: number }>)
      : []
  const initialNorth = initialAllocation.find((row) => row.route === 'ROUTE_NORTH')?.amountZar || 0
  const initialSouth = initialAllocation.find((row) => row.route === 'ROUTE_SOUTH')?.amountZar || 0
  const north = withEvidence ? expected.northAfterEvidenceZar : expected.northWithoutEvidenceZar
  const south = withEvidence ? expected.southAfterEvidenceZar : expected.southWithoutEvidenceZar
  const request = 'GET https://www.mozpaga.xyz/api/sandbox/scenario'
  const response = JSON.stringify(current, null, 2)

  return (
    <figure className={styles.replayPage} aria-labelledby="sandbox-routing-replay-title">
      <ol className={styles.stageList}>
        {LABELS.map((label, stageIndex) => (
          <li key={label}>
            <button
              type="button"
              className={index === stageIndex ? styles.active : undefined}
              onClick={() => setIndex(stageIndex)}
            >
              <span>{stageIndex + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>
      <div>
        <div className={styles.langTabs}>
          {(['Visual', 'Request', 'Response', 'Why'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={tab === item ? styles.active : undefined}
              onClick={() => setTab(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div className={styles.stageCard}>
          <div className={styles.replayHead}>
            <h2 id="sandbox-routing-replay-title">
              {index + 1} {current?.title}
            </h2>
            <span className={styles.synth}>Synthetic replay</span>
          </div>
          {tab === 'Visual' ? (
            <>
              {index === 4 ? (
                <p className={styles.bigPct}>
                  {expected.redirectedPct}%
                  <span>of the outstanding payment redirected</span>
                </p>
              ) : null}
              <p className={styles.why}>{current && 'recordedOutcome' in current ? current.recordedOutcome : ''}</p>
              {index === 4 ? (
                <>
                  <p className={styles.why}>
                    After two liquidity declines on North, PAGA redirects {formatZar(expected.reallocatedZar)} of
                    the remaining {formatZar(expected.outstandingZar)} to South.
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
                        <th>Allocation of outstanding {formatZar(expected.outstandingZar)}</th>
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
                        <td>{formatZar(expected.northAfterEvidenceZar - expected.northWithoutEvidenceZar)}</td>
                        <td>{formatZar(expected.reallocatedZar)}</td>
                      </tr>
                    </tbody>
                  </table>
                </>
              ) : null}
              {index === 1 ? (
                <div className={styles.routePills}>
                  <div className={styles.north}>
                    <small>NORTH</small>
                    <strong>{formatZar(initialNorth)}</strong>
                  </div>
                  <div>
                    <small>SOUTH</small>
                    <strong>{formatZar(initialSouth)}</strong>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
          {tab === 'Request' ? <pre className={styles.requestPane}>{request}</pre> : null}
          {tab === 'Response' ? <pre className={styles.requestPane}>{response}</pre> : null}
          {tab === 'Why' ? (
            <p className={styles.why}>
              {current && 'recordedOutcome' in current ? current.recordedOutcome : ''} The current sandbox
              snapshot in get_payments stays at the partial stage. This replay is recorded synthetic history,
              not live production settlement.
            </p>
          ) : null}
          <div className={styles.replayFoot}>
            <code>GET /api/sandbox/scenario</code>
            <div>
              <button type="button" className={styles.copyLilac} onClick={() => setIndex((value) => Math.max(0, value - 1))}>
                Back
              </button>{' '}
              <button
                type="button"
                className={styles.copyLilac}
                onClick={() => setIndex((value) => Math.min(LABELS.length - 1, value + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </div>
        <p className={styles.caption}>
          One recorded scenario. Every number on this page is returned by the endpoint, which the belief
          filter and allocator generated on two synthetic routes.
        </p>
      </div>
    </figure>
  )
}
