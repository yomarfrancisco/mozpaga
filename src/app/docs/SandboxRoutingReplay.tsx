import { sandboxRoutingScenario } from '@/lib/sandbox/scenario'
import styles from './docs.module.css'

type RouteAmount = { route: string; amountZar: number }

function zar(amount: number): string {
  return `R${String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}`
}

function stage(id: string) {
  return sandboxRoutingScenario.stages.find((row) => row.id === id)
}

function amountsOf(value: unknown): RouteAmount[] {
  return Array.isArray(value) ? (value as RouteAmount[]) : []
}

function amountOn(rows: RouteAmount[], route: string): number {
  return rows.find((row) => row.route === route)?.amountZar || 0
}

function RouteBars({
  rows,
  totalZar,
}: {
  rows: RouteAmount[]
  totalZar: number
}) {
  const routes = ['ROUTE_NORTH', 'ROUTE_SOUTH']
  return (
    <ul className={styles.replayBars}>
      {routes.map((route) => {
        const amount = amountOn(rows, route)
        const width = totalZar > 0 ? Math.max(0, Math.min(100, (amount / totalZar) * 100)) : 0
        return (
          <li key={route}>
            <div className={styles.replayBarMeta}>
              <span>{route}</span>
              <strong>{amount ? zar(amount) : '—'}</strong>
            </div>
            <div className={styles.replayTrack} aria-hidden="true">
              <span
                className={route === 'ROUTE_NORTH' ? styles.replayFillNorth : styles.replayFillSouth}
                style={{ width: `${width}%` }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function SandboxRoutingReplay() {
  const accepted = stage('accepted')
  const initial = stage('initial_allocation')
  const partial = stage('partial_settlement')
  const evidence = stage('new_evidence')
  const reallocation = stage('reallocation')
  const completed = stage('completed')
  const totalZar = accepted && 'totalZar' in accepted ? accepted.totalZar : 0
  const initialAllocation = initial && 'allocation' in initial ? amountsOf(initial.allocation) : []
  const withoutEvidence =
    reallocation && 'allocationWithoutNewEvidence' in reallocation
      ? amountsOf(reallocation.allocationWithoutNewEvidence)
      : []
  const updated = reallocation && 'allocation' in reallocation ? amountsOf(reallocation.allocation) : []
  const remainingZar = partial && 'remainingZar' in partial ? partial.remainingZar : 0
  const paidZar = partial && 'paidZar' in partial ? partial.paidZar : 0
  const evidenceRows = evidence && 'evidence' in evidence ? evidence.evidence : []
  const proofs = completed && 'proofs' in completed ? completed.proofs : []

  return (
    <figure className={styles.replay} aria-labelledby="sandbox-routing-replay-title">
      <figcaption id="sandbox-routing-replay-title" className={styles.replayCaption}>
        Synthetic routing replay for {sandboxRoutingScenario.paymentReference}. Amounts come from the
        recorded sandbox fixture.
      </figcaption>

      <ol className={styles.replayStages}>
        <li>
          <p className={styles.replayStep}>1. Initial allocation</p>
          <p className={styles.replayNote}>{zar(totalZar)} funded across two synthetic bank routes.</p>
          <RouteBars rows={initialAllocation} totalZar={totalZar} />
        </li>
        <li>
          <p className={styles.replayStep}>2. Partial settlement</p>
          <p className={styles.replayNote}>
            {zar(paidZar)} paid. {zar(remainingZar)} outstanding. The next decision allocates the
            outstanding balance again.
          </p>
        </li>
        <li>
          <p className={styles.replayStep}>3. New liquidity evidence</p>
          <ul className={styles.replayEvidence}>
            {evidenceRows.map((row) => (
              <li key={`${row.route}-${row.outcome}-${row.amountZar}`}>
                <span>{row.route}</span>
                <span>
                  {row.outcome === 'declined' ? 'declined for liquidity' : row.outcome} {zar(row.amountZar)}
                </span>
              </li>
            ))}
          </ul>
        </li>
        <li>
          <p className={styles.replayStep}>4. Outstanding balance reallocated</p>
          <p className={styles.replayNote}>
            Without the new evidence the outstanding {zar(remainingZar)} stays on ROUTE_NORTH. After the
            evidence it is split.
          </p>
          <div className={styles.replayCompare}>
            <div>
              <p className={styles.replayCompareLabel}>Without new evidence</p>
              <RouteBars rows={withoutEvidence} totalZar={remainingZar} />
            </div>
            <div>
              <p className={styles.replayCompareLabel}>After liquidity evidence</p>
              <RouteBars rows={updated} totalZar={remainingZar} />
            </div>
          </div>
        </li>
        <li>
          <p className={styles.replayStep}>5. Final settlement</p>
          <p className={styles.replayNote}>
            The recorded replay completes the remaining parts. The current sandbox snapshot stays at the
            partial stage.
          </p>
          <ul className={styles.replayProofs}>
            {proofs.map((proof) => (
              <li key={proof.id}>
                <span>
                  Part {proof.partNo} of {proof.partTotal}
                </span>
                <strong>{zar(proof.amountZar)}</strong>
              </li>
            ))}
          </ul>
        </li>
      </ol>
    </figure>
  )
}
