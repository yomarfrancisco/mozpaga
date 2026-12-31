/**
 * Focused within-bank follow-up. Development seeds 1000-1039 only.
 *
 *   pnpm exec tsx scripts/research-within-bank-followup.ts
 */
import {
  dayPhysicalBoundForSeed,
  runWithinBankEpisode,
  type AdmissionRule,
  type AllocatorRule,
} from '../functions/src/engine/simulator/withinBankEpisode'
import {
  DEVELOPMENT_SEEDS,
  WITHIN_BANK_CYCLES,
  WITHIN_BANK_START,
  bankingDayCount,
  solveExactDay,
  type WithinBankCondition,
} from '../functions/src/engine/simulator/withinBankWorld'
import type { InfoMode, MemoryMode } from '../functions/src/engine/simulator/withinBankLearn'
import { episodeFailureBound, formatInterval, mean, pairedInterval } from '../functions/src/engine/simulator/researchStats'

const SEEDS = DEVELOPMENT_SEEDS
const RELIABILITY_BAR = 0.9
const UNFUNDED_BAR = 0.1

type Spec = {
  mode: InfoMode
  admission?: AdmissionRule
  allocator?: AllocatorRule
  explore?: boolean
  memory?: MemoryMode
  recentLimit?: number
  trace?: boolean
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
      admission: spec.admission ?? 'accept-all',
      allocator: spec.allocator ?? 'customer-first',
      explore: spec.explore,
      memory: spec.memory,
      recentLimit: spec.recentLimit,
      trace: spec.trace,
    })
  )
}

function summarise(rows: ReturnType<typeof run>) {
  const failed = rows.filter((row) => row.amountReliability + 1e-9 < 1).length
  const reliable = rows.filter(
    (row) => row.amountReliability + 1e-9 >= RELIABILITY_BAR && (row.accepted <= 0 || row.unfunded / row.accepted <= UNFUNDED_BAR + 1e-9)
  ).length
  return {
    presented: mean(rows.map((row) => row.presented)),
    accepted: mean(rows.map((row) => row.accepted)),
    onTime: mean(rows.map((row) => row.onTime)),
    presentedRel: mean(rows.map((row) => row.presentedReliability)),
    acceptedRel: mean(rows.map((row) => row.amountReliability)),
    countRel: mean(rows.map((row) => row.countReliability)),
    unfunded: mean(rows.map((row) => row.unfunded)),
    capitalHours: mean(rows.map((row) => row.capitalHours)),
    reuse: mean(rows.map((row) => row.reuse)),
    failedAttempts: mean(rows.map((row) => row.failedAttempts)),
    failed,
    reliable,
    failBound: episodeFailureBound(failed, rows.length),
    rows,
  }
}

function cell(condition: WithinBankCondition, spec: Spec) {
  return summarise(run(condition, spec))
}

write('Within-bank follow-up. Development seeds 1000-1039. Evaluation seeds closed.')
write(`Pre-specified commercial bar: on-time/accepted >= ${RELIABILITY_BAR} and unfunded/accepted <= ${UNFUNDED_BAR}.`)
write('')

write('1. Factorial: information x ranking x exploration')
const FACTOR_CONDITIONS: WithinBankCondition[] = [
  'strong-heterogeneity',
  'favouritism-switch',
  'sparse-observations',
  'stochastic-clocks',
]
for (const condition of FACTOR_CONDITIONS) {
  write(`condition ${condition}`)
  write('info | rank | explore | on-time | accepted rel | unfunded')
  const cells: Record<string, ReturnType<typeof summarise>> = {}
  for (const mode of ['bank', 'path'] as InfoMode[]) {
    for (const allocator of ['customer-first', 'recovery-aware'] as AllocatorRule[]) {
      for (const explore of [false, true]) {
        const key = `${mode}|${allocator}|${explore ? 'explore' : 'noexplore'}`
        const row = cell(condition, { mode, allocator, explore })
        cells[key] = row
        write(`${mode} | ${allocator} | ${explore ? 'on' : 'off'} | ${row.onTime.toFixed(2)} | ${row.acceptedRel.toFixed(3)} | ${row.unfunded.toFixed(2)}`)
      }
    }
  }
  const pathInfo = (rank: string, explore: string) =>
    cells[`path|${rank}|${explore}`]!.rows.map((row, index) => row.onTime - cells[`bank|${rank}|${explore}`]!.rows[index]!.onTime)
  const recovery = (mode: string, explore: string) =>
    cells[`${mode}|recovery-aware|${explore}`]!.rows.map((row, index) => row.onTime - cells[`${mode}|customer-first|${explore}`]!.rows[index]!.onTime)
  const exploration = (mode: string, rank: string) =>
    cells[`${mode}|${rank}|explore`]!.rows.map((row, index) => row.onTime - cells[`${mode}|${rank}|noexplore`]!.rows[index]!.onTime)
  write(`path-info | customer-first | noexplore ${formatInterval(pairedInterval(pathInfo('customer-first', 'noexplore')))}`)
  write(`path-info | recovery-aware | explore ${formatInterval(pairedInterval(pathInfo('recovery-aware', 'explore')))}`)
  write(`recovery rank | path | noexplore ${formatInterval(pairedInterval(recovery('path', 'noexplore')))}`)
  write(`recovery rank | path | explore ${formatInterval(pairedInterval(recovery('path', 'explore')))}`)
  write(`exploration | path | recovery-aware ${formatInterval(pairedInterval(exploration('path', 'recovery-aware')))}`)
  write(`exploration | bank | recovery-aware ${formatInterval(pairedInterval(exploration('bank', 'recovery-aware')))}`)
  const interaction = cells['path|recovery-aware|explore']!.rows.map((row, index) => {
    const pathRecExp = row.onTime
    const pathRecNo = cells['path|recovery-aware|noexplore']!.rows[index]!.onTime
    const bankRecExp = cells['bank|recovery-aware|explore']!.rows[index]!.onTime
    const bankRecNo = cells['bank|recovery-aware|noexplore']!.rows[index]!.onTime
    return pathRecExp - pathRecNo - (bankRecExp - bankRecNo)
  })
  write(`interaction path-info x exploration under recovery-aware ${formatInterval(pairedInterval(interaction))}`)
  write('')
}

write('Stochastic traces, seed 1000')
for (const spec of [
  { mode: 'bank' as InfoMode, allocator: 'recovery-aware' as AllocatorRule, explore: true },
  { mode: 'path' as InfoMode, allocator: 'recovery-aware' as AllocatorRule, explore: true },
  { mode: 'path' as InfoMode, allocator: 'customer-first' as AllocatorRule, explore: false },
]) {
  const row = runWithinBankEpisode({ seed: 1000, condition: 'stochastic-clocks', ...spec, trace: true })
  write(`${spec.mode} ${spec.allocator} explore=${spec.explore} on-time ${row.onTime} paths ${JSON.stringify(row.pathFunded)}`)
  for (const trace of row.traces.slice(0, 8)) {
    write(
      `  c${trace.cycle}h${trace.hour} ${trace.invoiceId} -> ${trace.pathId} amt ${trace.amount} custEst ${trace.customerEst.toFixed(1)} recEst ${trace.recoveryEst.toFixed(1)} liquid ${trace.liquidBefore.toFixed(1)}`
    )
  }
}
write('')

write('2. Commercial reliability under commitment-safe admission')
write('condition | policy | presented | accepted | on-time | on-time/presented | on-time/accepted | count rel | unfunded | capital-hours | reuse | fail eps | reliable eps')
const COMMERCIAL: WithinBankCondition[] = ['strong-heterogeneity', 'favouritism-switch', 'sparse-observations', 'stochastic-clocks', 'weak-heterogeneity']
for (const condition of COMMERCIAL) {
  for (const spec of [
    { label: 'bank customer-first', mode: 'bank' as InfoMode, allocator: 'customer-first' as AllocatorRule, explore: false },
    { label: 'path customer-first', mode: 'path' as InfoMode, allocator: 'customer-first' as AllocatorRule, explore: false },
    { label: 'bank recovery explore', mode: 'bank' as InfoMode, allocator: 'recovery-aware' as AllocatorRule, explore: true },
    { label: 'path recovery explore', mode: 'path' as InfoMode, allocator: 'recovery-aware' as AllocatorRule, explore: true },
    { label: 'adaptive recovery explore', mode: 'hierarchical-adaptive' as InfoMode, allocator: 'recovery-aware' as AllocatorRule, explore: true },
    { label: 'clairvoyant recovery', mode: 'clairvoyant-current' as InfoMode, allocator: 'recovery-aware' as AllocatorRule, explore: false },
  ]) {
    const row = cell(condition, { ...spec, admission: 'commitment-safe' })
    write(
      `${condition} | ${spec.label} | ${row.presented.toFixed(2)} | ${row.accepted.toFixed(2)} | ${row.onTime.toFixed(2)} | ${row.presentedRel.toFixed(3)} | ${row.acceptedRel.toFixed(3)} | ${row.countRel.toFixed(3)} | ${row.unfunded.toFixed(2)} | ${row.capitalHours.toFixed(1)} | ${row.reuse.toFixed(2)} | ${row.failed}/40 upper ${row.failBound.upper.toFixed(3)} | ${row.reliable}/40`
    )
  }
}
write('')

write('3. Adaptive hierarchical learning, accept-all recovery-aware with exploration')
write('condition | bank | path | hierarchical | adaptive | adaptive minus path | adaptive minus hierarchical')
for (const condition of ['weak-heterogeneity', 'strong-heterogeneity', 'sparse-observations', 'stochastic-clocks'] as WithinBankCondition[]) {
  const bank = cell(condition, { mode: 'bank', allocator: 'recovery-aware', explore: true })
  const path = cell(condition, { mode: 'path', allocator: 'recovery-aware', explore: true })
  const hier = cell(condition, { mode: 'hierarchical', allocator: 'recovery-aware', explore: true })
  const adaptive = cell(condition, { mode: 'hierarchical-adaptive', allocator: 'recovery-aware', explore: true })
  write(
    `${condition} | ${bank.onTime.toFixed(2)} | ${path.onTime.toFixed(2)} | ${hier.onTime.toFixed(2)} | ${adaptive.onTime.toFixed(2)} | ${formatInterval(pairedInterval(adaptive.rows.map((row, index) => row.onTime - path.rows[index]!.onTime)))} | ${formatInterval(pairedInterval(adaptive.rows.map((row, index) => row.onTime - hier.rows[index]!.onTime)))}`
  )
}
write('')

write('4. Non-stationary treatment, path learning, recovery-aware explore')
write('condition | all-history | last-12 | adaptive memory | last-12 minus all | adaptive minus all')
for (const condition of ['favouritism-switch', 'gradual-deterioration', 'sibling-switch', 'bank-shock', 'shock-recovery', 'sparse-observations'] as WithinBankCondition[]) {
  const all = cell(condition, { mode: 'path', allocator: 'recovery-aware', explore: true, memory: 'all' })
  const recent = cell(condition, { mode: 'path', allocator: 'recovery-aware', explore: true, memory: 'recent12' })
  const adaptive = cell(condition, { mode: 'path', allocator: 'recovery-aware', explore: true, memory: 'adaptive' })
  write(
    `${condition} | ${all.onTime.toFixed(2)} | ${recent.onTime.toFixed(2)} | ${adaptive.onTime.toFixed(2)} | ${formatInterval(pairedInterval(recent.rows.map((row, index) => row.onTime - all.rows[index]!.onTime)))} | ${formatInterval(pairedInterval(adaptive.rows.map((row, index) => row.onTime - all.rows[index]!.onTime)))}`
  )
}
write('bank-shock bank-level vs path-level')
const shockBank = cell('bank-shock', { mode: 'bank', allocator: 'recovery-aware', explore: true })
const shockPath = cell('bank-shock', { mode: 'path', allocator: 'recovery-aware', explore: true })
write(`bank-shock bank ${shockBank.onTime.toFixed(2)} path ${shockPath.onTime.toFixed(2)} path-bank ${formatInterval(pairedInterval(shockPath.rows.map((row, index) => row.onTime - shockBank.rows[index]!.onTime)))}`)
write('')

write('5. Nested path diversity, same bank pools, recovery-aware explore')
write('world | none | bank | path | clairvoyant | path minus bank | bound')
for (const condition of ['strong-heterogeneity', 'path-clone-3', 'path-diversity-3', 'path-diversity-4', 'bank-diversity-3'] as WithinBankCondition[]) {
  const none = cell(condition, { mode: 'none', allocator: 'recovery-aware', explore: true })
  const bank = cell(condition, { mode: 'bank', allocator: 'recovery-aware', explore: true })
  const path = cell(condition, { mode: 'path', allocator: 'recovery-aware', explore: true })
  const clair = cell(condition, { mode: 'clairvoyant-current', allocator: 'recovery-aware', explore: false })
  write(
    `${condition} | ${none.onTime.toFixed(2)} | ${bank.onTime.toFixed(2)} | ${path.onTime.toFixed(2)} | ${clair.onTime.toFixed(2)} | ${formatInterval(pairedInterval(path.rows.map((row, index) => row.onTime - bank.rows[index]!.onTime)))} | ${mean(SEEDS.map((seed) => dayPhysicalBoundForSeed(seed, condition))).toFixed(2)}`
  )
}
write('')

write('6. Feasibility and capital ceiling')
const bankingDays = bankingDayCount(WITHIN_BANK_CYCLES)
write(`start ${WITHIN_BANK_START}; cycles ${WITHIN_BANK_CYCLES}; banking days ${bankingDays}`)
write(`one-reuse capital per banking day = 30 * 2 = 60; unrestricted ceiling if every banking day binds = ${bankingDays * 60}`)
write(`mean reported day-bound ${mean(SEEDS.map((seed) => dayPhysicalBoundForSeed(seed, 'strong-heterogeneity'))).toFixed(2)}`)
const reuseExact = solveExactDay({
  invoices: [
    { id: 'i1', amount: 6, arriveAt: 0, deadlineAt: 18 },
    { id: 'i2', amount: 6, arriveAt: 8, deadlineAt: 26 },
  ],
  paths: [
    { id: 'fast-customer', bankId: 'bank-a', access: 8, customerHours: 6, recoveryHours: 14 },
    { id: 'fast-recovery', bankId: 'bank-a', access: 8, customerHours: 10, recoveryHours: 6 },
  ],
  bankPool: { 'bank-a': 12 },
  openingLiquid: 6,
})
write(`exact recovery-vs-customer assignment ${JSON.stringify(reuseExact.assignment)} on-time ${reuseExact.onTime}`)
const strongPath = cell('strong-heterogeneity', { mode: 'path', allocator: 'recovery-aware', explore: true })
const strongClair = cell('strong-heterogeneity', { mode: 'clairvoyant-current', allocator: 'recovery-aware', explore: false })
const strongOffline = cell('strong-heterogeneity', { mode: 'offline-day', allocator: 'customer-first', explore: false })
write(`strong path recovery ${strongPath.onTime.toFixed(2)} clairvoyant recovery ${strongClair.onTime.toFixed(2)} offline customer-first ${strongOffline.onTime.toFixed(2)} reuse path ${strongPath.reuse.toFixed(2)}`)
write('Learned recovery-aware can beat current-state clairvoyant when the clairvoyant heuristic still ranks by the customer clock.')
write('Offline day search assigns whole invoices and can skip a partial fill that the greedy runner later funds.')
write('')

write('Bank-maximum cold-start diagnostic on strong heterogeneity')
write('If an unobserved sibling inherits the bank maximum delivery, a2 would be treated as 6h rather than 16h.')
write('That prior overestimates the slow sibling and underestimates the value of waiting for direct evidence.')
