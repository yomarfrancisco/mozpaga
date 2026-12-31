/**
 * Commercial feasibility, 99% reliability, admission and capital carryover.
 * Development seeds 1000-1039 only. Evaluation seeds stay closed.
 *
 *   pnpm exec tsx scripts/research-within-bank-commercial.ts
 */
import { invoicesForDay, runWithinBankEpisode, type AdmissionRule, type AllocatorRule } from '../functions/src/engine/simulator/withinBankEpisode'
import { exactReliableDay, relaxedUpperBound } from '../functions/src/engine/simulator/withinBankFeasibility'
import {
  DEVELOPMENT_SEEDS,
  worldFor,
  type WithinBankCondition,
} from '../functions/src/engine/simulator/withinBankWorld'
import type { InfoMode } from '../functions/src/engine/simulator/withinBankLearn'
import {
  bootstrapInterval,
  formatInterval,
  mean,
  pairedInterval,
  wilsonInterval,
} from '../functions/src/engine/simulator/researchStats'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import { policyC, policyMpc, policyB } from '../functions/src/engine/control/policies'
import { runValidatedEpisode } from '../functions/src/engine/simulator/validatedDemand'

const SEEDS = DEVELOPMENT_SEEDS
const TARGET = 0.99
const SENSITIVITY = [0.9, 0.95, 0.975, 0.99, 1]

type Spec = {
  name: string
  mode: InfoMode
  admission: AdmissionRule
  allocator: AllocatorRule
  explore?: boolean
  reserveZar?: number
  openingZar?: number
  patienceHours?: number
  clockBufferHours?: number
}

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function run(condition: WithinBankCondition, spec: Spec) {
  return SEEDS.map((seed) =>
    runWithinBankEpisode({
      seed,
      condition,
      mode: spec.mode,
      admission: spec.admission,
      allocator: spec.allocator,
      explore: spec.explore,
      reserveZar: spec.reserveZar,
      openingZar: spec.openingZar,
      patienceHours: spec.patienceHours,
      clockBufferHours: spec.clockBufferHours,
    })
  )
}

function summarise(rows: ReturnType<typeof run>) {
  const amount = rows.map((row) => row.amountReliability)
  const count = rows.map((row) => row.countReliability)
  const acceptedInvoices = rows.reduce((sum, row) => sum + row.failures.length + Math.round(row.countReliability > 0 ? 0 : 0), 0)
  void acceptedInvoices
  const onTimeCount = rows.reduce((sum, row) => {
    const acceptedGuess = row.accepted > 0 ? row.accepted : 0
    void acceptedGuess
    return sum
  }, 0)
  void onTimeCount
  const reliable99 = rows.filter((row) => row.amountReliability + 1e-9 >= TARGET).length
  const lcb = bootstrapInterval(amount)
  return {
    presented: mean(rows.map((row) => row.presented)),
    accepted: mean(rows.map((row) => row.accepted)),
    refused: mean(rows.map((row) => row.refused)),
    deferred: mean(rows.map((row) => row.deferred)),
    abandoned: mean(rows.map((row) => row.abandoned)),
    onTime: mean(rows.map((row) => row.onTime)),
    late: mean(rows.map((row) => row.late)),
    unfunded: mean(rows.map((row) => row.unfunded)),
    amountRel: mean(amount),
    countRel: mean(count),
    amountLcb: lcb.lo,
    countWilson: wilsonInterval(rows.filter((row) => row.countReliability + 1e-9 >= 1).length, rows.length),
    reliable99,
    idle: mean(rows.map((row) => row.idleCapitalHours)),
    reuse: mean(rows.map((row) => row.reuse)),
    terminal: mean(rows.map((row) => row.terminalLiquid)),
    carried: mean(rows.map((row) => row.carriedCapital[1] ?? 0)),
    rows,
  }
}

function line(condition: string, spec: Spec, row: ReturnType<typeof summarise>) {
  write(
    [
      condition,
      spec.name,
      row.presented.toFixed(2),
      row.accepted.toFixed(2),
      row.refused.toFixed(2),
      row.deferred.toFixed(2),
      row.abandoned.toFixed(2),
      row.onTime.toFixed(2),
      row.amountRel.toFixed(3),
      row.countRel.toFixed(3),
      row.amountLcb.toFixed(3),
      `${row.reliable99}/40`,
      row.unfunded.toFixed(2),
      row.late.toFixed(2),
      row.idle.toFixed(1),
      row.reuse.toFixed(2),
      row.terminal.toFixed(2),
    ].join(' | ')
  )
}

write('Within-bank commercial feasibility. Seeds 1000-1039. Evaluation seeds closed.')
write('Primary research reliability target: 99% of accepted amount and accepted invoice count.')
write('90% was introduced in the within-bank follow-up script; earlier admission research used amount LCB >= 0.99.')
write('')

write('1. Reliability restoration and admission')
write('condition | policy | presented | accepted | refused | deferred | abandoned | on-time | amt rel | count rel | amt LCB | eps>=99 | unfunded | late | idle-h | reuse | terminal')
const CONDITIONS: WithinBankCondition[] = [
  'homogeneous',
  'weak-heterogeneity',
  'strong-heterogeneity',
  'stochastic-clocks',
  'congestion-divergence',
  'favouritism-switch',
  'sparse-observations',
  'path-clone-3',
  'path-diversity-3',
]
const POLICIES: Spec[] = [
  { name: 'bank CF safe', mode: 'bank', admission: 'commitment-safe', allocator: 'customer-first', explore: false },
  { name: 'path CF safe', mode: 'path', admission: 'commitment-safe', allocator: 'customer-first', explore: false },
  { name: 'path rec safe', mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true },
  { name: 'path rec reliable', mode: 'path', admission: 'reliable-safe', allocator: 'recovery-aware', explore: true, patienceHours: 6, clockBufferHours: 2 },
  { name: 'path CF reliable', mode: 'path', admission: 'reliable-safe', allocator: 'customer-first', explore: false, patienceHours: 6, clockBufferHours: 2 },
  { name: 'clair CF reliable', mode: 'clairvoyant-current', admission: 'reliable-safe', allocator: 'customer-first', explore: false, patienceHours: 6, clockBufferHours: 0 },
  { name: 'clair rec reliable', mode: 'clairvoyant-current', admission: 'reliable-safe', allocator: 'recovery-aware', explore: false, patienceHours: 6, clockBufferHours: 0 },
]
const stored: Record<string, Record<string, ReturnType<typeof summarise>>> = {}
for (const condition of CONDITIONS) {
  stored[condition] = {}
  for (const spec of POLICIES) {
    const row = summarise(run(condition, spec))
    stored[condition]![spec.name] = row
    line(condition, spec, row)
  }
}
write('')

write('Sensitivity: share of episodes meeting each observed reliability point, strong path rec safe')
const strongSafe = stored['strong-heterogeneity']!['path rec safe']!
for (const point of SENSITIVITY) {
  const n = strongSafe.rows.filter((row) => row.amountReliability + 1e-9 >= point).length
  write(`  amount rel >= ${point}: ${n}/40`)
}
write('')

write('2. Feasibility references')
write('condition | presented | clock feasible | relaxed upper | feasible lower | lower/presented')
for (const condition of CONDITIONS) {
  const refs = SEEDS.map((seed) => relaxedUpperBound(seed, condition, 30))
  write(
    `${condition} | ${mean(refs.map((row) => row.presented)).toFixed(2)} | ${mean(refs.map((row) => row.clockFeasible)).toFixed(2)} | ${mean(refs.map((row) => row.relaxedUpper)).toFixed(2)} | ${mean(refs.map((row) => row.feasibleLower)).toFixed(2)} | ${(mean(refs.map((row) => row.feasibleLower)) / mean(refs.map((row) => row.presented))).toFixed(3)}`
  )
}
const world = worldFor('strong-heterogeneity')
const day = invoicesForDay(1000, 1).slice(0, 4)
const exact = exactReliableDay({
  invoices: day.map((invoice) => ({ id: invoice.id, amount: invoice.amount, arriveAt: invoice.arriveAt % 24 })),
  paths: world.paths.map((path) => ({
    id: path.id,
    bankId: path.bankId,
    access: path.accessNominal,
    customerHours: path.customerHours + path.queueNormal,
    recoveryHours: path.recoveryHours + path.queueNormal * 0.5,
  })),
  bankPool: { 'bank-a': 80, 'bank-b': 70 },
  openingLiquid: 30,
})
write(`exact reliable first-four invoices seed 1000 day 1: accepted ${exact.accepted} assignment ${JSON.stringify(exact.assignment)}`)
write('')

write('3. Failure diagnosis, strong heterogeneity, path recovery commitment-safe, seed 1000')
const failRun = runWithinBankEpisode({
  seed: 1000,
  condition: 'strong-heterogeneity',
  mode: 'path',
  admission: 'commitment-safe',
  allocator: 'recovery-aware',
  explore: true,
  trace: true,
})
write(`seed 1000 accepted ${failRun.accepted} onTime ${failRun.onTime} rel ${failRun.amountReliability.toFixed(3)} failures ${failRun.failures.length}`)
for (const failure of failRun.failures.slice(0, 8)) {
  const fundedTrace = failRun.traces.filter((row) => row.invoiceId === failure.invoiceId)
  write(
    `  ${failure.invoiceId} amt ${failure.amount} accept ${failure.acceptedAt} deadline ${failure.deadlineAt} path ${failure.pathId} funded ${failure.funded} paid ${failure.customerPaidAt} recovered ${failure.recoveredAt} kind ${failure.kind} traces ${JSON.stringify(fundedTrace)}`
  )
}
write('')

write('4. Capital carryover and reserve')
write('condition | policy | on-time | amt rel | accepted | carried into cycle 1 | terminal | idle-h')
for (const condition of ['homogeneous', 'weak-heterogeneity', 'strong-heterogeneity', 'stochastic-clocks'] as WithinBankCondition[]) {
  for (const spec of [
    { name: 'deploy all reliable', mode: 'path' as InfoMode, admission: 'reliable-safe' as AdmissionRule, allocator: 'customer-first' as AllocatorRule, explore: false, reserveZar: 0, patienceHours: 6, clockBufferHours: 2 },
    { name: 'reserve 10 reliable', mode: 'path' as InfoMode, admission: 'reliable-safe' as AdmissionRule, allocator: 'customer-first' as AllocatorRule, explore: false, reserveZar: 10, patienceHours: 6, clockBufferHours: 2 },
    { name: 'reserve 10 rec reliable', mode: 'path' as InfoMode, admission: 'reliable-safe' as AdmissionRule, allocator: 'recovery-aware' as AllocatorRule, explore: true, reserveZar: 10, patienceHours: 6, clockBufferHours: 2 },
  ]) {
    const row = summarise(run(condition, spec))
    write(`${condition} | ${spec.name} | ${row.onTime.toFixed(2)} | ${row.amountRel.toFixed(3)} | ${row.accepted.toFixed(2)} | ${row.carried.toFixed(2)} | ${row.terminal.toFixed(2)} | ${row.idle.toFixed(1)}`)
  }
  const deploy = summarise(run(condition, { name: 'deploy', mode: 'path', admission: 'reliable-safe', allocator: 'customer-first', explore: false, reserveZar: 0, patienceHours: 6, clockBufferHours: 2 }))
  const reserve = summarise(run(condition, { name: 'reserve', mode: 'path', admission: 'reliable-safe', allocator: 'customer-first', explore: false, reserveZar: 10, patienceHours: 6, clockBufferHours: 2 }))
  write(`  reserve minus deploy on-time ${formatInterval(pairedInterval(reserve.rows.map((row, i) => row.onTime - deploy.rows[i]!.onTime)))}`)
}
write('')

write('5. Capital-throughput frontier, path CF reliable, 99% observed amount reliability')
write('capital | condition | on-time | accepted | amt rel | amt LCB | meets mean 99 | meets LCB 99')
for (const capital of [16, 22, 30, 45, 70]) {
  for (const condition of ['homogeneous', 'weak-heterogeneity', 'strong-heterogeneity', 'stochastic-clocks', 'path-diversity-3'] as WithinBankCondition[]) {
    const row = summarise(run(condition, { name: 'frontier', mode: 'path', admission: 'reliable-safe', allocator: 'customer-first', explore: false, openingZar: capital, patienceHours: 6, clockBufferHours: 2 }))
    write(
      `${capital} | ${condition} | ${row.onTime.toFixed(2)} | ${row.accepted.toFixed(2)} | ${row.amountRel.toFixed(3)} | ${row.amountLcb.toFixed(3)} | ${row.amountRel + 1e-9 >= 0.99} | ${row.amountLcb + 1e-9 >= 0.99}`
    )
  }
}
write('')

write('6. Path intelligence at 99%, reliable-safe customer-first, capital 30')
for (const condition of CONDITIONS) {
  const bank = stored[condition]!['bank CF safe']!
  const path = stored[condition]!['path CF reliable']!
  write(`${condition} path reliable minus bank safe on-time ${formatInterval(pairedInterval(path.rows.map((row, i) => row.onTime - bank.rows[i]!.onTime)))} path rel ${path.amountRel.toFixed(3)} bank rel ${bank.amountRel.toFixed(3)}`)
}
write('')

write('7. Frozen SAC / MPC / heuristic B on the older validatedDemand path-conflict world, no retraining')
for (const policy of [
  { name: 'heuristic B', choose: policyB },
  { name: 'MPC', choose: policyMpc },
  { name: 'frozen SAC', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
]) {
  const rows = SEEDS.map((seed) =>
    runValidatedEpisode({
      seed,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'commitment-safe',
      choose: policy.choose,
      deadlineMode: 'rolling-18-instruct',
      openingZar: 30,
      openingHold: 0,
    })
  )
  write(
    `${policy.name} on-time ${mean(rows.map((row) => row.onTime)).toFixed(2)} accepted ${mean(rows.map((row) => row.accepted)).toFixed(2)} amt rel ${mean(rows.map((row) => row.amountReliability)).toFixed(3)} replenished ${mean(rows.map((row) => row.replenished)).toFixed(2)}`
  )
}
write('Within-bank SAC is not scored: the frozen representation has no within-bank path state.')
write('')

write('8. Accounting seed 1000 homogeneous path CF reliable')
const acct = runWithinBankEpisode({
  seed: 1000,
  condition: 'homogeneous',
  mode: 'path',
  admission: 'reliable-safe',
  allocator: 'customer-first',
  explore: false,
  patienceHours: 6,
  clockBufferHours: 2,
})
write(`presented ${acct.presented} accepted ${acct.accepted} refused ${acct.refused} deferred ${acct.deferred} abandoned ${acct.abandoned} onTime ${acct.onTime} late ${acct.late} unfunded ${acct.unfunded}`)
write(`opening 30 terminal liquid ${acct.terminalLiquid.toFixed(2)} in-flight ${acct.inFlightEnd.toFixed(2)} reuse ${acct.reuse.toFixed(2)} carried ${acct.carriedCapital.map((v) => v.toFixed(1)).join(',')}`)
write(`recon ${acct.reconOk}`)
