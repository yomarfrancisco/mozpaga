/**
 * Trace the validated continuous-demand ledger.
 *
 *   pnpm exec tsx scripts/research-validated-demand-trace.ts
 */
import { policyBayesianUnrestricted } from '../functions/src/engine/control/policies'
import { runValidatedEpisode } from '../functions/src/engine/simulator/validatedDemand'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function report(name: string, recoveryAware: boolean, admission: 'accept-all' | 'commitment-safe') {
  const row = runValidatedEpisode({
    seed: 1000,
    mode: 'arriving',
    condition: 'path-conflict',
    admission,
    choose: policyBayesianUnrestricted,
    recoveryAware,
    particleCount: 80,
    trace: true,
  })
  write(`\n${name}`)
  write(
    `presented=${row.presented.toFixed(1)} accepted=${row.accepted.toFixed(1)} refused=${row.refused.toFixed(1)} queued=${row.queued.toFixed(1)} funded=${row.funded.toFixed(1)} unfunded=${row.unfunded.toFixed(1)} onTime=${row.onTime.toFixed(1)} late=${row.late.toFixed(1)} outstanding=${row.outstanding.toFixed(1)} failed=${row.failed.toFixed(1)} censored=${row.censored.toFixed(1)} recon=${row.reconOk}`
  )
  write(`on-time/presented=${(row.onTimePresented * 100).toFixed(1)}% on-time/accepted=${(row.onTimeAccepted * 100).toFixed(1)}% capitalHours=${row.capitalHours.toFixed(1)}`)
  write('id | amt | arrive | deadline | accept | path | fundedAt | paidAt | recoveredAt | class')
  for (const invoice of row.traces.slice(0, 14)) {
    write(
      `${invoice.id} | ${invoice.amount} | ${invoice.arriveAt} | ${invoice.deadlineAt} | ${invoice.acceptedAt ?? '-'} | ${invoice.pathId ?? '-'} | ${invoice.fundedAt ?? '-'} | ${invoice.customerPaidAt ?? '-'} | ${invoice.recoveredAt ?? '-'} | ${invoice.classification}`
    )
  }
  const counts: Record<string, number> = {}
  for (const invoice of row.traces) counts[invoice.classification] = (counts[invoice.classification] || 0) + invoice.amount
  write(`class amounts ${JSON.stringify(counts)}`)
}

report('Validated arriving Bayesian recovery, accept-all', true, 'accept-all')
report('Validated arriving Bayesian, accept-all', false, 'accept-all')
report('Validated arriving Bayesian recovery, commitment-safe', true, 'commitment-safe')
