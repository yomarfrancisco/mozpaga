/**
 * Follow-up diagnostics for admission-control, comparable capital, and outcome reconciliation.
 * Seeds 1000-1039 only. Does not open the untouched evaluation set.
 *
 *   pnpm exec tsx scripts/research-admission-control-diagnostics.ts
 */
import {
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import {
  runValidatedEpisode,
  type PolicyFn,
} from '../functions/src/engine/simulator/validatedDemand'
import {
  bootstrapInterval,
  formatInterval,
  mean,
  pairedInterval,
  wilsonInterval,
} from '../functions/src/engine/simulator/researchStats'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const sac = policyC(LIVE_SAC_WEIGHTS, () => 0.3)

type NamedPolicy = { name: string; choose: PolicyFn; recoveryAware?: boolean }

const policies: NamedPolicy[] = [
  { name: 'speed-aware sequential', choose: policySpeedAwareAdaptive },
  { name: 'heuristic B', choose: policyB },
  { name: 'recovery-aware Bayesian', choose: policyBayesianUnrestricted, recoveryAware: true },
  { name: 'MPC', choose: policyMpc },
  { name: 'SAC', choose: sac },
]

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function run(policy: NamedPolicy, extra: Record<string, unknown> = {}) {
  return SEEDS.map((seed) =>
    runValidatedEpisode({
      seed,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'commitment-safe',
      choose: policy.choose,
      recoveryAware: policy.recoveryAware,
      deadlineMode: 'rolling-18-instruct',
      ...extra,
    })
  )
}

write('Admission-control diagnostics. Seeds 1000-1039. Evaluation set closed.')

write('\nJ. Replenishment under accept-all versus commitment-safe')
write('admission | policy | on-time | replenished | mean hold | mean liquid | refused capital | refused speed')
for (const admission of ['accept-all', 'commitment-safe'] as const) {
  for (const policy of policies) {
    process.stderr.write(`replenish | ${admission} | ${policy.name}\n`)
    const rows = run(policy, { admission })
    write(
      [
        admission,
        policy.name,
        formatInterval(pairedInterval(rows.map((row) => row.onTime))),
        formatInterval(pairedInterval(rows.map((row) => row.replenished)), 2),
        formatInterval(pairedInterval(rows.map((row) => row.meanHold)), 2),
        formatInterval(pairedInterval(rows.map((row) => row.meanLiquid)), 2),
        formatInterval(pairedInterval(rows.map((row) => row.refusedCapital)), 2),
        formatInterval(pairedInterval(rows.map((row) => row.refusedSpeed)), 2),
      ].join(' | ')
    )
  }
}

write('\nK. Comparable working capital: zar 30, hold 0')
write('policy | accepted | on-time | amount rel | amount LCB | capital-h | replenished | mean liquid | path a/b/rail')
for (const policy of policies) {
  process.stderr.write(`equal-30 | ${policy.name}\n`)
  const rows = run(policy, { openingZar: 30, openingHold: 0 })
  const amount = bootstrapInterval(rows.map((row) => row.amountReliability))
  write(
    [
      policy.name,
      formatInterval(pairedInterval(rows.map((row) => row.accepted))),
      formatInterval(pairedInterval(rows.map((row) => row.onTime))),
      formatInterval(amount, 3),
      amount.lo.toFixed(3),
      formatInterval(pairedInterval(rows.map((row) => row.capitalHours)), 1),
      formatInterval(pairedInterval(rows.map((row) => row.replenished)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.meanLiquid)), 2),
      `${mean(rows.map((row) => row.pathFunded['bank-a'] || 0)).toFixed(2)}/${mean(rows.map((row) => row.pathFunded['bank-b'] || 0)).toFixed(2)}/${mean(rows.map((row) => row.pathFunded.rail || 0)).toFixed(2)}`,
    ].join(' | ')
  )
}

write('\nL. Comparable working capital: zar 22, hold 0')
write('policy | accepted | on-time | amount rel | capital-h | mean liquid | path a/b/rail')
for (const policy of policies) {
  process.stderr.write(`equal-22 | ${policy.name}\n`)
  const rows = run(policy, { openingZar: 22, openingHold: 0 })
  write(
    [
      policy.name,
      formatInterval(pairedInterval(rows.map((row) => row.accepted))),
      formatInterval(pairedInterval(rows.map((row) => row.onTime))),
      formatInterval(bootstrapInterval(rows.map((row) => row.amountReliability)), 3),
      formatInterval(pairedInterval(rows.map((row) => row.capitalHours)), 1),
      formatInterval(pairedInterval(rows.map((row) => row.meanLiquid)), 2),
      `${mean(rows.map((row) => row.pathFunded['bank-a'] || 0)).toFixed(2)}/${mean(rows.map((row) => row.pathFunded['bank-b'] || 0)).toFixed(2)}/${mean(rows.map((row) => row.pathFunded.rail || 0)).toFixed(2)}`,
    ].join(' | ')
  )
}

write('\nM. Outcome reconciliation across seeds 1000-1039')
write('policy | presented | accepted | refused | on-time | late | failed | outstanding | unfunded | censored | queued | funded | gap | invoices | on-time invoices | late invoices | breaches | partial invoices')
for (const policy of policies) {
  process.stderr.write(`recon | ${policy.name}\n`)
  const rows = SEEDS.map((seed) =>
    runValidatedEpisode({
      seed,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'commitment-safe',
      choose: policy.choose,
      recoveryAware: policy.recoveryAware,
      deadlineMode: 'rolling-18-instruct',
      trace: true,
    })
  )
  const sum = (pick: (row: (typeof rows)[number]) => number) => rows.reduce((total, row) => total + pick(row), 0)
  let partial = 0
  let classCounts: Record<string, number> = {}
  for (const row of rows) {
    for (const invoice of row.traces) {
      classCounts[invoice.classification] = (classCounts[invoice.classification] || 0) + 1
      if (invoice.acceptedAt != null && invoice.classification !== 'on-time') partial += 1
    }
  }
  write(
    [
      policy.name,
      mean(rows.map((row) => row.presented)).toFixed(2),
      mean(rows.map((row) => row.accepted)).toFixed(2),
      mean(rows.map((row) => row.refused)).toFixed(2),
      mean(rows.map((row) => row.onTime)).toFixed(2),
      mean(rows.map((row) => row.late)).toFixed(2),
      mean(rows.map((row) => row.failed)).toFixed(2),
      mean(rows.map((row) => row.outstanding)).toFixed(2),
      mean(rows.map((row) => row.unfunded)).toFixed(2),
      mean(rows.map((row) => row.censored)).toFixed(2),
      mean(rows.map((row) => row.queued)).toFixed(2),
      mean(rows.map((row) => row.funded)).toFixed(2),
      mean(rows.map((row) => row.acceptedReconcileGap)).toFixed(4),
      String(sum((row) => row.acceptedCount)),
      String(sum((row) => row.onTimeCount)),
      String(sum((row) => row.lateCount)),
      String(sum((row) => row.breachCount)),
      String(partial),
    ].join(' | ')
  )
  write(`  classes ${JSON.stringify(classCounts)}`)
  const amount = bootstrapInterval(rows.map((row) => row.amountReliability))
  const count = wilsonInterval(sum((row) => row.onTimeCount), sum((row) => row.acceptedCount))
  write(`  amount LCB ${amount.lo.toFixed(4)} | count Wilson lo ${count.lo.toFixed(4)} n=${sum((row) => row.acceptedCount)}`)
}

write('\nN. Recovery-aware invoices that are accepted but not on-time, all seeds')
{
  let shown = 0
  for (const seed of SEEDS) {
    const row = runValidatedEpisode({
      seed,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'commitment-safe',
      choose: policyBayesianUnrestricted,
      recoveryAware: true,
      deadlineMode: 'rolling-18-instruct',
      trace: true,
    })
    for (const invoice of row.traces.filter((item) => item.acceptedAt != null && item.classification !== 'on-time')) {
      write(
        `seed ${seed} ${invoice.id} amount=${invoice.amount} class=${invoice.classification} fundedAt=${invoice.fundedAt} paid=${invoice.customerPaidAt} recovered=${invoice.recoveredAt} path=${invoice.pathId}`
      )
      shown += 1
    }
  }
  write(`non-ontime accepted invoices=${shown}`)
}

write('\nO. Fair frontier. Total working capital = zar, hold = 0. Commitment-safe. Amount LCB >= 0.99')
write('capital | policy | on-time | accepted | amount rel | amount LCB | count Wilson lo | breaches | capital-h')
const FAIR = [8, 12, 16, 22, 30, 38, 45, 70, 140]
const fairFrontier: Record<string, Array<{ capital: number; onTime: number; lcb: number }>> = {}
for (const capital of FAIR) {
  for (const policy of policies) {
    process.stderr.write(`fair | ${capital} | ${policy.name}\n`)
    const rows = run(policy, { openingZar: capital, openingHold: 0 })
    const amount = bootstrapInterval(rows.map((row) => row.amountReliability))
    const invoices = rows.reduce((sum, row) => sum + row.acceptedCount, 0)
    const onTimeInvoices = rows.reduce((sum, row) => sum + row.onTimeCount, 0)
    const count = wilsonInterval(onTimeInvoices, invoices)
    const onTime = mean(rows.map((row) => row.onTime))
    fairFrontier[policy.name] = fairFrontier[policy.name] || []
    fairFrontier[policy.name]!.push({ capital, onTime, lcb: amount.lo })
    write(
      [
        String(capital),
        policy.name,
        formatInterval(pairedInterval(rows.map((row) => row.onTime))),
        formatInterval(pairedInterval(rows.map((row) => row.accepted))),
        formatInterval(amount, 3),
        amount.lo.toFixed(3),
        count.lo.toFixed(3),
        String(rows.reduce((sum, row) => sum + row.breachCount, 0)),
        formatInterval(pairedInterval(rows.map((row) => row.capitalHours)), 1),
      ].join(' | ')
    )
  }
}

write('\nFair capital required for on-time >= 120 at amount LCB >= 0.99')
for (const policy of policies) {
  const hit = (fairFrontier[policy.name] || []).find((row) => row.onTime >= 120 && row.lcb >= 0.99)
  write(`${policy.name} | ${hit ? hit.capital : 'not reached'}`)
}

write('\nP. Delayed clocks at comparable capital zar 30 hold 0')
write('delay | policy | accepted | on-time | amount rel | present-to-instruct | breaches')
for (const delay of [
  { name: 'none', extra: { openingZar: 30, openingHold: 0 } },
  { name: 'accept+2', extra: { openingZar: 30, openingHold: 0, acceptDelayHours: 2 } },
  { name: 'instruct+2', extra: { openingZar: 30, openingHold: 0, instructDelayHours: 2 } },
  { name: 'accept+2 instruct+2', extra: { openingZar: 30, openingHold: 0, acceptDelayHours: 2, instructDelayHours: 2 } },
  { name: 'present clock', extra: { openingZar: 30, openingHold: 0, deadlineMode: 'rolling-18-present' } },
  { name: 'present clock accept+2 instruct+2', extra: { openingZar: 30, openingHold: 0, deadlineMode: 'rolling-18-present', acceptDelayHours: 2, instructDelayHours: 2 } },
]) {
  for (const policy of policies.filter((row) => row.name === 'SAC' || row.name === 'MPC' || row.name === 'recovery-aware Bayesian')) {
    process.stderr.write(`delay30 | ${delay.name} | ${policy.name}\n`)
    const rows = run(policy, delay.extra)
    write(
      [
        delay.name,
        policy.name,
        formatInterval(pairedInterval(rows.map((row) => row.accepted))),
        formatInterval(pairedInterval(rows.map((row) => row.onTime))),
        formatInterval(bootstrapInterval(rows.map((row) => row.amountReliability)), 3),
        formatInterval(pairedInterval(rows.map((row) => row.meanPresentToInstruct)), 2),
        String(rows.reduce((sum, row) => sum + row.breachCount, 0)),
      ].join(' | ')
    )
  }
}

write('\nQ. Heuristic B reliability equivalence versus SAC, margin 1pp')
{
  const sacRows = run(policies.find((row) => row.name === 'SAC')!)
  const bRows = run(policies.find((row) => row.name === 'heuristic B')!)
  const diffs = sacRows.map((row, index) => row.amountReliability - bRows[index]!.amountReliability)
  const interval = pairedInterval(diffs)
  write(`heuristic B | amount-rel diff ${formatInterval(interval, 3)} | significant=${interval.lo > 0 || interval.hi < 0}`)
}
