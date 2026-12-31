/**
 * Admission-control interaction, capital-hours, frontier, and methodology inputs.
 * Does not open the untouched evaluation set. Seeds 1000-1039 only.
 *
 *   pnpm exec tsx scripts/research-admission-control-frontier.ts
 */
import {
  policyAdaptiveSequential,
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import {
  runValidatedEpisode,
  type AdmissionSpec,
  type PolicyFn,
} from '../functions/src/engine/simulator/validatedDemand'
import {
  bootstrapInterval,
  formatInterval,
  mean,
  pairedEquivalence,
  pairedInterval,
  wilsonInterval,
} from '../functions/src/engine/simulator/researchStats'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const CAPITALS = [8, 12, 16, 22, 30, 45, 70, 140]
const SPECS: AdmissionSpec[] = ['commitment-safe', 'capital-only', 'speed-only', 'liquid-only', 'funded-clock', 'probability-80']

type NamedPolicy = { name: string; choose: PolicyFn; recoveryAware?: boolean }

const sac = policyC(LIVE_SAC_WEIGHTS, () => 0.3)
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

function withAction(choose: PolicyFn, edit: (action: ReturnType<PolicyFn>) => ReturnType<PolicyFn>): PolicyFn {
  return (view) => edit(choose(view))
}

function mix(route: PolicyFn, capital: PolicyFn): PolicyFn {
  return (view) => {
    const routed = route(view)
    const controlled = capital(view)
    return {
      budgets: routed.budgets,
      reserve: controlled.reserve,
      replenish: controlled.replenish,
      vaultUse: 0,
    }
  }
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

function summarise(name: string, rows: ReturnType<typeof runValidatedEpisode>[]) {
  const invoices = rows.reduce((sum, row) => sum + row.acceptedCount, 0)
  const onTimeInvoices = rows.reduce((sum, row) => sum + row.onTimeCount, 0)
  const breaches = rows.reduce((sum, row) => sum + row.breachCount, 0)
  const amount = bootstrapInterval(rows.map((row) => row.amountReliability))
  const count = wilsonInterval(onTimeInvoices, invoices)
  write(
    [
      name,
      formatInterval(pairedInterval(rows.map((row) => row.presented))),
      formatInterval(pairedInterval(rows.map((row) => row.accepted))),
      formatInterval(pairedInterval(rows.map((row) => row.onTime))),
      formatInterval(amount, 3),
      `${count.p.toFixed(3)} [${count.lo.toFixed(3)}, ${count.hi.toFixed(3)}] n=${invoices}`,
      formatInterval(pairedInterval(rows.map((row) => row.capitalHours)), 1),
      String(breaches),
      formatInterval(pairedInterval(rows.map((row) => row.unfunded)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.failed)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.outstanding)), 2),
    ].join(' | ')
  )
}

write('Admission-control interaction. Rolling 18h from instruction. Seeds 1000-1039. Evaluation set closed.')

write('\nA. Baseline commitment-safe')
write('policy | presented | accepted | on-time | amount rel bootstrap | count rel Wilson | capital-h | breaches | unfunded | failed | outstanding')
const baseline: Record<string, ReturnType<typeof runValidatedEpisode>[]> = {}
for (const policy of policies) {
  process.stderr.write(`baseline | ${policy.name}\n`)
  baseline[policy.name] = run(policy)
  summarise(policy.name, baseline[policy.name]!)
}

write('\nB. Accept-all routing comparison')
write('policy | accepted | on-time | amount rel | capital-h | path bank-a | path bank-b | path rail')
for (const policy of policies) {
  process.stderr.write(`accept-all | ${policy.name}\n`)
  const rows = SEEDS.map((seed) =>
    runValidatedEpisode({
      seed,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'accept-all',
      choose: policy.choose,
      recoveryAware: policy.recoveryAware,
      deadlineMode: 'rolling-18-instruct',
    })
  )
  write(
    [
      policy.name,
      formatInterval(pairedInterval(rows.map((row) => row.accepted))),
      formatInterval(pairedInterval(rows.map((row) => row.onTime))),
      formatInterval(bootstrapInterval(rows.map((row) => row.amountReliability)), 3),
      formatInterval(pairedInterval(rows.map((row) => row.capitalHours)), 1),
      formatInterval(pairedInterval(rows.map((row) => row.pathFunded['bank-a'] || 0))),
      formatInterval(pairedInterval(rows.map((row) => row.pathFunded['bank-b'] || 0))),
      formatInterval(pairedInterval(rows.map((row) => row.pathFunded.rail || 0))),
    ].join(' | ')
  )
}

write('\nC. Ablations and crossed controllers')
const sacNoReserve = withAction(sac, (action) => ({ ...action, reserve: {} }))
const sacNoReplenish = withAction(sac, (action) => ({ ...action, replenish: [] }))
const sacNoBudgets = withAction(sac, (action) => ({ ...action, budgets: {} }))
const mpcNoReserve = withAction(policyMpc, (action) => ({ ...action, reserve: {} }))
const mpcNoReplenish = withAction(policyMpc, (action) => ({ ...action, replenish: [] }))
const ablations: NamedPolicy[] = [
  { name: 'SAC full', choose: sac },
  { name: 'SAC no reserve', choose: sacNoReserve },
  { name: 'SAC no replenish', choose: sacNoReplenish },
  { name: 'SAC no budgets', choose: sacNoBudgets },
  { name: 'SAC routing + MPC capital', choose: mix(sac, policyMpc) },
  { name: 'MPC routing + SAC capital', choose: mix(policyMpc, sac) },
  { name: 'MPC full', choose: policyMpc },
  { name: 'MPC no reserve', choose: mpcNoReserve },
  { name: 'MPC no replenish', choose: mpcNoReplenish },
  { name: 'speed-aware + SAC capital', choose: mix(policySpeedAwareAdaptive, sac) },
  { name: 'recovery-aware + SAC capital', choose: mix(policyBayesianUnrestricted, sac), recoveryAware: true },
]
write('policy | accepted | on-time | amount rel | capital-h | mean reserve | replenished | refused capital | refused speed | mean liquid | mean open need')
for (const policy of ablations) {
  process.stderr.write(`ablation | ${policy.name}\n`)
  const rows = run(policy)
  write(
    [
      policy.name,
      formatInterval(pairedInterval(rows.map((row) => row.accepted))),
      formatInterval(pairedInterval(rows.map((row) => row.onTime))),
      formatInterval(bootstrapInterval(rows.map((row) => row.amountReliability)), 3),
      formatInterval(pairedInterval(rows.map((row) => row.capitalHours)), 1),
      formatInterval(pairedInterval(rows.map((row) => row.meanReserved)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.replenished)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.refusedCapital)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.refusedSpeed)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.meanLiquid)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.meanOpenNeed)), 2),
    ].join(' | ')
  )
}

write('\nD. Alternative admission specifications')
write('spec | policy | accepted | on-time | amount rel | count rel | capital-h')
for (const spec of SPECS) {
  for (const policy of policies) {
    process.stderr.write(`spec | ${spec} | ${policy.name}\n`)
    const rows = run(policy, { admissionSpec: spec })
    const invoices = rows.reduce((sum, row) => sum + row.acceptedCount, 0)
    const onTimeInvoices = rows.reduce((sum, row) => sum + row.onTimeCount, 0)
    const count = wilsonInterval(onTimeInvoices, invoices)
    write(
      [
        spec,
        policy.name,
        formatInterval(pairedInterval(rows.map((row) => row.accepted))),
        formatInterval(pairedInterval(rows.map((row) => row.onTime))),
        formatInterval(bootstrapInterval(rows.map((row) => row.amountReliability)), 3),
        `${count.p.toFixed(3)} [${count.lo.toFixed(3)}, ${count.hi.toFixed(3)}]`,
        formatInterval(pairedInterval(rows.map((row) => row.capitalHours)), 1),
      ].join(' | ')
    )
  }
}

write('\nE. Capital accounting traces')
write('policy | pathFunded a/b/rail | pathCapitalHours a/b/rail | idle | idle with open demand | reuse | mean hold | mean deployed')
for (const policy of policies) {
  const rows = baseline[policy.name]!
  write(
    [
      policy.name,
      `${mean(rows.map((row) => row.pathFunded['bank-a'] || 0)).toFixed(2)}/${mean(rows.map((row) => row.pathFunded['bank-b'] || 0)).toFixed(2)}/${mean(rows.map((row) => row.pathFunded.rail || 0)).toFixed(2)}`,
      `${mean(rows.map((row) => row.pathCapitalHours['bank-a'] || 0)).toFixed(1)}/${mean(rows.map((row) => row.pathCapitalHours['bank-b'] || 0)).toFixed(1)}/${mean(rows.map((row) => row.pathCapitalHours.rail || 0)).toFixed(1)}`,
      formatInterval(pairedInterval(rows.map((row) => row.idleCapital)), 1),
      formatInterval(pairedInterval(rows.map((row) => row.idleWithOpenDemand)), 1),
      formatInterval(pairedInterval(rows.map((row) => row.reuse)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.meanHold)), 2),
      formatInterval(pairedInterval(rows.map((row) => row.meanDeployed)), 2),
    ].join(' | ')
  )
}

write('\nF. Recovery-aware accepted vs on-time reconciliation, seed 1000')
const recTrace = runValidatedEpisode({
  seed: 1000,
  mode: 'arriving',
  condition: 'path-conflict',
  admission: 'commitment-safe',
  choose: policyBayesianUnrestricted,
  recoveryAware: true,
  deadlineMode: 'rolling-18-instruct',
  trace: true,
})
write(
  `accepted=${recTrace.accepted} onTime=${recTrace.onTime} late=${recTrace.late} failed=${recTrace.failed} outstanding=${recTrace.outstanding} unfunded=${recTrace.unfunded} funded=${recTrace.funded}`
)
for (const invoice of recTrace.traces.filter((row) => row.acceptedAt != null && row.classification !== 'on-time')) {
  write(`  ${invoice.id} amount=${invoice.amount} class=${invoice.classification} fundedAt=${invoice.fundedAt} paid=${invoice.customerPaidAt}`)
}

write('\nG. Capital-throughput frontier. Commitment-safe. Reliability target: amount LCB >= 0.99')
write('capital | policy | on-time | accepted | amount rel | amount LCB | count Wilson lo | breaches')
const frontier: Record<string, Array<{ capital: number; onTime: number; lcb: number }>> = {}
for (const capital of CAPITALS) {
  for (const policy of policies) {
    process.stderr.write(`frontier | ${capital} | ${policy.name}\n`)
    const rows = run(policy, { openingZar: capital })
    const amount = bootstrapInterval(rows.map((row) => row.amountReliability))
    const invoices = rows.reduce((sum, row) => sum + row.acceptedCount, 0)
    const onTimeInvoices = rows.reduce((sum, row) => sum + row.onTimeCount, 0)
    const count = wilsonInterval(onTimeInvoices, invoices)
    const onTime = mean(rows.map((row) => row.onTime))
    frontier[policy.name] = frontier[policy.name] || []
    frontier[policy.name]!.push({ capital, onTime, lcb: amount.lo })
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
      ].join(' | ')
    )
  }
}

write('\nH. Delayed clocks. Presentation, acceptance and instruction separated.')
write('delay | policy | accepted | on-time | amount rel | present-to-instruct | breaches')
for (const delay of [
  { name: 'accept+2', extra: { acceptDelayHours: 2 } },
  { name: 'instruct+2', extra: { instructDelayHours: 2 } },
  { name: 'accept+2 instruct+2', extra: { acceptDelayHours: 2, instructDelayHours: 2 } },
  { name: 'present clock accept+2', extra: { acceptDelayHours: 2, deadlineMode: 'rolling-18-present' } },
]) {
  for (const policy of policies.filter((row) => row.name === 'SAC' || row.name === 'MPC' || row.name === 'recovery-aware Bayesian')) {
    process.stderr.write(`delay | ${delay.name} | ${policy.name}\n`)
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

write('\nI. Reliability equivalence, margin 1 percentage point')
const sacRows = baseline.SAC!
for (const name of ['MPC', 'recovery-aware Bayesian', 'speed-aware sequential']) {
  const other = baseline[name]!
  const diffs = sacRows.map((row, index) => row.amountReliability - other[index]!.amountReliability)
  const eq = pairedEquivalence(diffs, 0.01)
  write(`${name} | amount-rel diff ${formatInterval(eq, 3)} | significant=${eq.significant} | equivalent=${eq.equivalent}`)
}

write('\nFrontier capital required for on-time >= 120 at amount LCB >= 0.99')
for (const policy of policies) {
  const hit = (frontier[policy.name] || []).find((row) => row.onTime >= 120 && row.lcb >= 0.99)
  write(`${policy.name} | ${hit ? hit.capital : 'not reached'}`)
}
