/**
 * Follow-up slices for the admission frontier.
 * Development seeds 1000-1039 only.
 */
import { runWithinBankEpisode, type AdmissionRule, type AllocatorRule } from '../functions/src/engine/simulator/withinBankEpisode'
import { DEVELOPMENT_SEEDS, type WithinBankCondition } from '../functions/src/engine/simulator/withinBankWorld'
import type { InfoMode } from '../functions/src/engine/simulator/withinBankLearn'
import { bootstrapInterval, formatInterval, mean, pairedInterval } from '../functions/src/engine/simulator/researchStats'

const SEEDS = DEVELOPMENT_SEEDS

function run(condition: WithinBankCondition, spec: {
  mode: InfoMode
  admission: AdmissionRule
  allocator: AllocatorRule
  explore?: boolean
  openingZar?: number
  exposureCap?: number
  clockMarginHours?: number
}) {
  return SEEDS.map((seed) => runWithinBankEpisode({ seed, condition, ...spec }))
}

function line(label: string, rows: ReturnType<typeof run>) {
  const amount = rows.map((row) => row.amountReliability)
  const count = rows.map((row) => row.countReliability)
  process.stdout.write(
    `${label} | acc ${mean(rows.map((r) => r.accepted)).toFixed(2)} on ${mean(rows.map((r) => r.onTime)).toFixed(2)} late ${mean(rows.map((r) => r.late)).toFixed(2)} unf ${mean(rows.map((r) => r.unfunded)).toFixed(2)} ref ${mean(rows.map((r) => r.refused)).toFixed(2)} amt ${mean(amount).toFixed(3)} LCB ${bootstrapInterval(amount).lo.toFixed(3)} cnt ${mean(count).toFixed(3)} cLCB ${bootstrapInterval(count).lo.toFixed(3)} eps99 ${rows.filter((r) => r.amountReliability + 1e-9 >= 0.99).length}/40\n`
  )
}

process.stdout.write('Learned finer caps, capital 30\n')
for (const condition of ['homogeneous', 'weak-heterogeneity', 'strong-heterogeneity', 'stochastic-clocks', 'congestion-divergence'] as WithinBankCondition[]) {
  for (const cap of [26, 28, 32, 34, 36, 38]) {
    line(`${condition} cap ${cap} rec`, run(condition, { mode: 'path', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, exposureCap: cap }))
    line(`${condition} cap ${cap} CF`, run(condition, { mode: 'path', admission: 'exposure-cap', allocator: 'customer-first', explore: false, exposureCap: cap }))
  }
}

process.stdout.write('\nClairvoyant caps, strong, capital 30 and 70\n')
for (const capital of [30, 45, 70]) {
  for (const cap of [16, 20, 24, 30, 36, 40, 50, 60, 80]) {
    line(`strong clair CF cap ${cap} k${capital}`, run('strong-heterogeneity', { mode: 'clairvoyant-current', admission: 'exposure-cap', allocator: 'customer-first', explore: false, openingZar: capital, exposureCap: cap }))
    line(`strong clair rec cap ${cap} k${capital}`, run('strong-heterogeneity', { mode: 'clairvoyant-current', admission: 'exposure-cap', allocator: 'recovery-aware', explore: false, openingZar: capital, exposureCap: cap }))
    line(`strong path CF cap ${cap} k${capital}`, run('strong-heterogeneity', { mode: 'path', admission: 'exposure-cap', allocator: 'customer-first', explore: false, openingZar: capital, exposureCap: cap }))
    line(`strong path rec cap ${cap} k${capital}`, run('strong-heterogeneity', { mode: 'path', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, openingZar: capital, exposureCap: cap }))
  }
}

process.stdout.write('\nHomogeneous capital frontier, learned cap 30 and commitment-safe\n')
for (const capital of [30, 45, 70]) {
  line(`homog safe rec k${capital}`, run('homogeneous', { mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true, openingZar: capital }))
  line(`homog cap 30 rec k${capital}`, run('homogeneous', { mode: 'path', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, openingZar: capital, exposureCap: 30 }))
  line(`homog clair safe rec k${capital}`, run('homogeneous', { mode: 'clairvoyant-current', admission: 'commitment-safe', allocator: 'recovery-aware', explore: false, openingZar: capital }))
}

process.stdout.write('\nState recovery with exploration matched to recovery-aware\n')
for (const condition of ['homogeneous', 'strong-heterogeneity'] as WithinBankCondition[]) {
  for (const capital of [30, 70]) {
    const rec = run(condition, { mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true, openingZar: capital })
    const cf = run(condition, { mode: 'path', admission: 'commitment-safe', allocator: 'customer-first', explore: true, openingZar: capital })
    const state = run(condition, { mode: 'path', admission: 'commitment-safe', allocator: 'state-recovery', explore: true, openingZar: capital })
    process.stdout.write(
      `${condition} k${capital} rec ${mean(rec.map((r) => r.onTime)).toFixed(2)}/${mean(rec.map((r) => r.amountReliability)).toFixed(3)} CF ${mean(cf.map((r) => r.onTime)).toFixed(2)}/${mean(cf.map((r) => r.amountReliability)).toFixed(3)} state ${mean(state.map((r) => r.onTime)).toFixed(2)}/${mean(state.map((r) => r.amountReliability)).toFixed(3)} state-rec ${formatInterval(pairedInterval(state.map((r, i) => r.onTime - rec[i]!.onTime)))} state-CF ${formatInterval(pairedInterval(state.map((r, i) => r.onTime - cf[i]!.onTime)))}\n`
    )
  }
}

process.stdout.write('\nPath intelligence at cap 30, equivalent admission\n')
for (const condition of ['homogeneous', 'weak-heterogeneity', 'strong-heterogeneity', 'stochastic-clocks'] as WithinBankCondition[]) {
  const bank = run(condition, { mode: 'bank', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, exposureCap: 30 })
  const path = run(condition, { mode: 'path', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, exposureCap: 30 })
  process.stdout.write(
    `${condition} bank ${mean(bank.map((r) => r.onTime)).toFixed(2)}/${mean(bank.map((r) => r.amountReliability)).toFixed(3)} path ${mean(path.map((r) => r.onTime)).toFixed(2)}/${mean(path.map((r) => r.amountReliability)).toFixed(3)} path-bank ${formatInterval(pairedInterval(path.map((r, i) => r.onTime - bank[i]!.onTime)))}\n`
  )
}

process.stdout.write('\nFailure mix, strong seed-average\n')
for (const spec of [
  { name: 'safe rec', admission: 'commitment-safe' as AdmissionRule, allocator: 'recovery-aware' as AllocatorRule, explore: true },
  { name: 'cap 30 CF', admission: 'exposure-cap' as AdmissionRule, allocator: 'customer-first' as AllocatorRule, explore: false, exposureCap: 30 },
  { name: 'cap 20 CF', admission: 'exposure-cap' as AdmissionRule, allocator: 'customer-first' as AllocatorRule, explore: false, exposureCap: 20 },
]) {
  const rows = SEEDS.map((seed) => runWithinBankEpisode({ seed, condition: 'strong-heterogeneity', mode: 'path', ...spec }))
  const late = mean(rows.map((r) => r.failures.filter((f) => f.kind === 'late').reduce((s, f) => s + f.amount, 0)))
  const unfunded = mean(rows.map((r) => r.failures.filter((f) => f.kind === 'unfunded').reduce((s, f) => s + f.amount, 0)))
  process.stdout.write(`${spec.name} late ${late.toFixed(2)} unfunded ${unfunded.toFixed(2)} refused ${mean(rows.map((r) => r.refused)).toFixed(2)}\n`)
}

process.stdout.write('\nCap 30 CF strong traces seed 1000\n')
const trace = runWithinBankEpisode({
  seed: 1000,
  condition: 'strong-heterogeneity',
  mode: 'path',
  admission: 'exposure-cap',
  allocator: 'customer-first',
  explore: false,
  exposureCap: 30,
  trace: true,
})
process.stdout.write(`accepted ${trace.accepted} onTime ${trace.onTime} rel ${trace.amountReliability.toFixed(3)} refused ${trace.refused} late ${trace.late}\n`)
for (const row of trace.traces.slice(0, 8)) {
  process.stdout.write(`  c${row.cycle}h${row.hour} ${row.invoiceId} -> ${row.pathId} amt ${row.amount} cust ${row.customerEst.toFixed(1)} rec ${row.recoveryEst.toFixed(1)} liquid ${row.liquidBefore.toFixed(1)}\n`)
}
for (const fail of trace.failures.slice(0, 6)) {
  process.stdout.write(`  fail ${fail.invoiceId} amt ${fail.amount} path ${fail.pathId} kind ${fail.kind} funded ${fail.funded} settled ${fail.settled}\n`)
}
