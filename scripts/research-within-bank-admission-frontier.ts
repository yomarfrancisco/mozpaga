/**
 * Commercial admission frontier and state-dependent recovery.
 * Development seeds 1000-1039 only. Evaluation seeds stay closed.
 *
 *   pnpm exec tsx scripts/research-within-bank-admission-frontier.ts
 */
import {
  runWithinBankEpisode,
  type AdmissionRule,
  type AllocatorRule,
} from '../functions/src/engine/simulator/withinBankEpisode'
import { DEVELOPMENT_SEEDS, type WithinBankCondition } from '../functions/src/engine/simulator/withinBankWorld'
import type { InfoMode } from '../functions/src/engine/simulator/withinBankLearn'
import { conservativeReliableDayBound, relaxedUpperBound } from '../functions/src/engine/simulator/withinBankFeasibility'
import { bootstrapInterval, formatInterval, mean, pairedInterval, wilsonInterval } from '../functions/src/engine/simulator/researchStats'
import { writeFileSync } from 'node:fs'

const SEEDS = DEVELOPMENT_SEEDS
const TARGETS = [0.9, 0.95, 0.975, 0.99, 1]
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

type Spec = {
  name: string
  mode: InfoMode
  admission: AdmissionRule
  allocator: AllocatorRule
  explore?: boolean
  openingZar?: number
  exposureCap?: number
  clockMarginHours?: number
  reserveZar?: number
  reserveHoldWhenOpen?: boolean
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
      openingZar: spec.openingZar,
      exposureCap: spec.exposureCap,
      clockMarginHours: spec.clockMarginHours,
      reserveZar: spec.reserveZar,
      reserveHoldWhenOpen: spec.reserveHoldWhenOpen,
    })
  )
}

function summarise(rows: ReturnType<typeof run>) {
  const amount = rows.map((row) => row.amountReliability)
  const count = rows.map((row) => row.countReliability)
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
    amountLcb: bootstrapInterval(amount).lo,
    countLcb: bootstrapInterval(count).lo,
    eps99: rows.filter((row) => row.amountReliability + 1e-9 >= 0.99).length,
    eps100: rows.filter((row) => row.amountReliability + 1e-9 >= 1).length,
    checks: mean(rows.map((row) => row.admissionChecks)),
    rejectCapital: mean(rows.map((row) => row.rejectCapital)),
    rejectClock: mean(rows.map((row) => row.rejectClock)),
    rejectExposure: mean(rows.map((row) => row.rejectExposure)),
    rejectJoint: mean(rows.map((row) => row.rejectJoint)),
    rejectCapacity: mean(rows.map((row) => row.rejectCapacity)),
    wouldRejectCapacity: mean(rows.map((row) => row.wouldRejectCapacity)),
    wouldRejectShared: mean(rows.map((row) => row.wouldRejectShared)),
    wouldRejectClock: mean(rows.map((row) => row.wouldRejectClock)),
    wouldRejectUncertainty: mean(rows.map((row) => row.wouldRejectUncertainty)),
    wouldRejectDeadline: mean(rows.map((row) => row.wouldRejectDeadline)),
    wouldRejectOutstanding: mean(rows.map((row) => row.wouldRejectOutstanding)),
    reserveBlocks: mean(rows.map((row) => row.reserveBlocks)),
    reserveSpendBlocks: mean(rows.map((row) => row.reserveSpendBlocks)),
    reservePreservedHours: mean(rows.map((row) => row.reservePreservedHours)),
    rows,
  }
}

write('Admission frontier. Seeds 1000-1039. Evaluation seeds closed. Primary target 99% accepted reliability.')
write('')

write('1. Admission audit, path recovery, commitment-safe, capital 30')
write('condition | accepted | on-time | amt rel | checks | reject capital | would capacity | would shared | would clock | would uncertainty | would deadline | would outstanding')
for (const condition of CONDITIONS) {
  const row = summarise(run(condition, { name: 'audit', mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true }))
  write(
    `${condition} | ${row.accepted.toFixed(2)} | ${row.onTime.toFixed(2)} | ${row.amountRel.toFixed(3)} | ${row.checks.toFixed(1)} | ${row.rejectCapital.toFixed(1)} | ${row.wouldRejectCapacity.toFixed(1)} | ${row.wouldRejectShared.toFixed(1)} | ${row.wouldRejectClock.toFixed(1)} | ${row.wouldRejectUncertainty.toFixed(1)} | ${row.wouldRejectDeadline.toFixed(1)} | ${row.wouldRejectOutstanding.toFixed(1)}`
  )
}
write('')

write('2. Frontier sweep')
write('condition | policy | accepted | on-time | late | unfunded | refused | deferred | abandoned | amt rel | count rel | amt LCB | count LCB | eps99 | eps100')
const CAPS = [8, 12, 16, 20, 24, 30, 40, 50, 60, 80, 100, 140, 220]
const MARGINS = [0, 2, 4, 6]
type Point = { condition: string; name: string; row: ReturnType<typeof summarise> }
const points: Point[] = []

function record(condition: WithinBankCondition, spec: Spec) {
  const row = summarise(run(condition, spec))
  points.push({ condition, name: spec.name, row })
  write(
    `${condition} | ${spec.name} | ${row.accepted.toFixed(2)} | ${row.onTime.toFixed(2)} | ${row.late.toFixed(2)} | ${row.unfunded.toFixed(2)} | ${row.refused.toFixed(2)} | ${row.deferred.toFixed(2)} | ${row.abandoned.toFixed(2)} | ${row.amountRel.toFixed(3)} | ${row.countRel.toFixed(3)} | ${row.amountLcb.toFixed(3)} | ${row.countLcb.toFixed(3)} | ${row.eps99}/40 | ${row.eps100}/40`
  )
}

for (const condition of CONDITIONS) {
  record(condition, { name: 'safe rec', mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true })
  record(condition, { name: 'safe CF', mode: 'path', admission: 'commitment-safe', allocator: 'customer-first', explore: false })
  record(condition, { name: 'safe state', mode: 'path', admission: 'commitment-safe', allocator: 'state-recovery', explore: false })
  record(condition, { name: 'joint rec', mode: 'path', admission: 'joint-book', allocator: 'recovery-aware', explore: true, clockMarginHours: 2, exposureCap: 80 })
  record(condition, { name: 'joint CF', mode: 'path', admission: 'joint-book', allocator: 'customer-first', explore: false, clockMarginHours: 2, exposureCap: 80 })
  record(condition, { name: 'clair safe rec', mode: 'clairvoyant-current', admission: 'commitment-safe', allocator: 'recovery-aware', explore: false })
  record(condition, { name: 'clair safe CF', mode: 'clairvoyant-current', admission: 'commitment-safe', allocator: 'customer-first', explore: false })
  record(condition, { name: 'clair joint CF', mode: 'clairvoyant-current', admission: 'joint-book', allocator: 'customer-first', explore: false, clockMarginHours: 2, exposureCap: 80 })
  for (const cap of CAPS) {
    record(condition, {
      name: `cap ${cap} rec`,
      mode: 'path',
      admission: 'exposure-cap',
      allocator: 'recovery-aware',
      explore: true,
      exposureCap: cap,
    })
    record(condition, {
      name: `cap ${cap} CF`,
      mode: 'path',
      admission: 'exposure-cap',
      allocator: 'customer-first',
      explore: false,
      exposureCap: cap,
    })
  }
  for (const margin of MARGINS) {
    record(condition, {
      name: `margin ${margin} rec`,
      mode: 'path',
      admission: 'clock-margin',
      allocator: 'recovery-aware',
      explore: true,
      clockMarginHours: margin,
    })
    record(condition, {
      name: `chosen ${margin} rec`,
      mode: 'path',
      admission: 'chosen-clock',
      allocator: 'recovery-aware',
      explore: true,
      clockMarginHours: margin,
    })
    record(condition, {
      name: `chosen ${margin} CF`,
      mode: 'path',
      admission: 'chosen-clock',
      allocator: 'customer-first',
      explore: false,
      clockMarginHours: margin,
    })
  }
}
write('')

write('3. Maximum on-time at each observed reliability target')
write('condition | target | best policy | accepted | on-time | amt rel | amt LCB | count rel | meets LCB')
for (const condition of CONDITIONS) {
  const local = points.filter((point) => point.condition === condition)
  for (const target of TARGETS) {
    const eligible = local.filter((point) => point.row.amountRel + 1e-9 >= target)
    if (!eligible.length) {
      write(`${condition} | ${target} | none | — | — | — | — | — | no`)
      continue
    }
    const best = eligible.reduce((winner, point) => (point.row.onTime > winner.row.onTime ? point : winner))
    write(
      `${condition} | ${target} | ${best.name} | ${best.row.accepted.toFixed(2)} | ${best.row.onTime.toFixed(2)} | ${best.row.amountRel.toFixed(3)} | ${best.row.amountLcb.toFixed(3)} | ${best.row.countRel.toFixed(3)} | ${best.row.amountLcb + 1e-9 >= target}`
    )
  }
}
write('')

write('4. State-dependent recovery versus customer-first and recovery-aware')
write('condition | capital | CF on-time/rel | rec on-time/rel | state on-time/rel | state minus rec | state minus CF')
for (const condition of ['homogeneous', 'weak-heterogeneity', 'strong-heterogeneity', 'stochastic-clocks'] as WithinBankCondition[]) {
  for (const capital of [30, 45, 70]) {
    const cf = summarise(run(condition, { name: 'cf', mode: 'path', admission: 'commitment-safe', allocator: 'customer-first', explore: false, openingZar: capital }))
    const rec = summarise(run(condition, { name: 'rec', mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true, openingZar: capital }))
    const state = summarise(run(condition, { name: 'state', mode: 'path', admission: 'commitment-safe', allocator: 'state-recovery', explore: false, openingZar: capital }))
    write(
      `${condition} | ${capital} | ${cf.onTime.toFixed(2)}/${cf.amountRel.toFixed(3)} | ${rec.onTime.toFixed(2)}/${rec.amountRel.toFixed(3)} | ${state.onTime.toFixed(2)}/${state.amountRel.toFixed(3)} | ${formatInterval(pairedInterval(state.rows.map((row, i) => row.onTime - rec.rows[i]!.onTime)))} | ${formatInterval(pairedInterval(state.rows.map((row, i) => row.onTime - cf.rows[i]!.onTime)))}`
    )
  }
}
write('')

write('5. Reserve audit')
for (const condition of ['homogeneous', 'strong-heterogeneity'] as WithinBankCondition[]) {
  const open = summarise(run(condition, { name: 'open', mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true, reserveZar: 0 }))
  const reserved = summarise(run(condition, { name: 'reserve', mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true, reserveZar: 10 }))
  const same = open.rows.every((row, i) => Math.abs(row.accepted - reserved.rows[i]!.accepted) < 1e-9 && Math.abs(row.onTime - reserved.rows[i]!.onTime) < 1e-9)
  const held = summarise(run(condition, { name: 'hold', mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true, reserveZar: 10, reserveHoldWhenOpen: true }))
  write(
    `${condition} reserve blocks ${reserved.reserveBlocks.toFixed(2)} spendBlocks ${reserved.reserveSpendBlocks.toFixed(2)} preservedHours ${reserved.reservePreservedHours.toFixed(2)} accepted ${open.accepted.toFixed(2)} vs ${reserved.accepted.toFixed(2)} on-time ${open.onTime.toFixed(2)} vs ${reserved.onTime.toFixed(2)} identical ${same}`
  )
  write(
    `${condition} hold-when-open spendBlocks ${held.reserveSpendBlocks.toFixed(2)} accepted ${held.accepted.toFixed(2)} on-time ${held.onTime.toFixed(2)} rel ${held.amountRel.toFixed(3)} vs open on-time ${open.onTime.toFixed(2)}`
  )
}
write('')

write('6. Strong heterogeneity 99% feasibility, capital 30 and 70')
{
  const bounds = SEEDS.map((seed) => conservativeReliableDayBound(seed, 'strong-heterogeneity', 30))
  const relaxed = SEEDS.map((seed) => relaxedUpperBound(seed, 'strong-heterogeneity', 30))
  write(
    `strong conservative exact day-sum ${mean(bounds.map((row) => row.conservativeExact)).toFixed(2)} congested-clock-feasible ${mean(bounds.map((row) => row.congestedClockFeasible)).toFixed(2)} relaxed upper ${mean(relaxed.map((row) => row.relaxedUpper)).toFixed(2)} presented ${mean(bounds.map((row) => row.presented)).toFixed(2)}`
  )
}
for (const capital of [30, 70]) {
  const candidates: Spec[] = [
    { name: 'clair CF safe', mode: 'clairvoyant-current', admission: 'commitment-safe', allocator: 'customer-first', explore: false, openingZar: capital },
    { name: 'clair rec safe', mode: 'clairvoyant-current', admission: 'commitment-safe', allocator: 'recovery-aware', explore: false, openingZar: capital },
    { name: 'clair CF joint', mode: 'clairvoyant-current', admission: 'joint-book', allocator: 'customer-first', explore: false, openingZar: capital, clockMarginHours: 2, exposureCap: 80 },
    { name: 'clair CF margin 4', mode: 'clairvoyant-current', admission: 'clock-margin', allocator: 'customer-first', explore: false, openingZar: capital, clockMarginHours: 4 },
    { name: 'clair CF cap 40', mode: 'clairvoyant-current', admission: 'exposure-cap', allocator: 'customer-first', explore: false, openingZar: capital, exposureCap: 40 },
    { name: 'path rec cap 40', mode: 'path', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, openingZar: capital, exposureCap: 40 },
    { name: 'path CF margin 4', mode: 'path', admission: 'clock-margin', allocator: 'customer-first', explore: false, openingZar: capital, clockMarginHours: 4 },
    { name: 'clair CF chosen 2', mode: 'clairvoyant-current', admission: 'chosen-clock', allocator: 'customer-first', explore: false, openingZar: capital, clockMarginHours: 2 },
    { name: 'clair rec chosen 2', mode: 'clairvoyant-current', admission: 'chosen-clock', allocator: 'recovery-aware', explore: false, openingZar: capital, clockMarginHours: 2 },
    { name: 'path rec chosen 2', mode: 'path', admission: 'chosen-clock', allocator: 'recovery-aware', explore: true, openingZar: capital, clockMarginHours: 2 },
    { name: 'path CF chosen 2', mode: 'path', admission: 'chosen-clock', allocator: 'customer-first', explore: false, openingZar: capital, clockMarginHours: 2 },
    { name: 'clair CF cap 16', mode: 'clairvoyant-current', admission: 'exposure-cap', allocator: 'customer-first', explore: false, openingZar: capital, exposureCap: 16 },
    { name: 'path rec cap 16', mode: 'path', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, openingZar: capital, exposureCap: 16 },
  ]
  for (const spec of candidates) {
    const row = summarise(run('strong-heterogeneity', spec))
    write(
      `strong cap ${capital} | ${spec.name} | acc ${row.accepted.toFixed(2)} on-time ${row.onTime.toFixed(2)} rel ${row.amountRel.toFixed(3)} LCB ${row.amountLcb.toFixed(3)} count ${row.countRel.toFixed(3)} eps99 ${row.eps99}/40`
    )
  }
}
write('')

write('7. Path intelligence at equivalent reliability, capital 30')
for (const condition of CONDITIONS) {
  const bank = summarise(run(condition, { name: 'bank', mode: 'bank', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true }))
  const path = summarise(run(condition, { name: 'path', mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true }))
  write(
    `${condition} bank ${bank.onTime.toFixed(2)}/${bank.amountRel.toFixed(3)} path ${path.onTime.toFixed(2)}/${path.amountRel.toFixed(3)} path-bank ${formatInterval(pairedInterval(path.rows.map((row, i) => row.onTime - bank.rows[i]!.onTime)))}`
  )
}
write('')

write('8. Representative traces, strong seed 1000')
for (const spec of [
  { name: 'safe rec', admission: 'commitment-safe' as AdmissionRule, allocator: 'recovery-aware' as AllocatorRule, explore: true },
  { name: 'cap 40 rec', admission: 'exposure-cap' as AdmissionRule, allocator: 'recovery-aware' as AllocatorRule, explore: true, exposureCap: 40 },
  { name: 'joint CF', admission: 'joint-book' as AdmissionRule, allocator: 'customer-first' as AllocatorRule, explore: false, clockMarginHours: 2, exposureCap: 80 },
]) {
  const row = runWithinBankEpisode({ seed: 1000, condition: 'strong-heterogeneity', mode: 'path', trace: true, ...spec })
  write(`${spec.name} accepted ${row.accepted} onTime ${row.onTime} rel ${row.amountReliability.toFixed(3)} refused ${row.refused} failures ${row.failures.length}`)
  for (const trace of row.traces.slice(0, 6)) {
    write(`  c${trace.cycle}h${trace.hour} ${trace.invoiceId} -> ${trace.pathId} amt ${trace.amount} cust ${trace.customerEst.toFixed(1)} rec ${trace.recoveryEst.toFixed(1)} liquid ${trace.liquidBefore.toFixed(1)}`)
  }
}

write('')
write(`Wilson 40/40 zero-failure upper ${wilsonInterval(40, 40).lo.toFixed(3)} is not the right episode test; amount LCB is reported separately.`)
writeFileSync(
  '/tmp/within-bank-admission-frontier.json',
  JSON.stringify(
    {
      points: points.map((point) => ({
        condition: point.condition,
        name: point.name,
        accepted: point.row.accepted,
        onTime: point.row.onTime,
        late: point.row.late,
        unfunded: point.row.unfunded,
        refused: point.row.refused,
        deferred: point.row.deferred,
        abandoned: point.row.abandoned,
        amountRel: point.row.amountRel,
        countRel: point.row.countRel,
        amountLcb: point.row.amountLcb,
        countLcb: point.row.countLcb,
        eps99: point.row.eps99,
        eps100: point.row.eps100,
      })),
    },
    null,
    2
  )
)
