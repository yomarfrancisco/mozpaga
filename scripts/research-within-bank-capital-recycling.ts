/**
 * Capital recycling, coverage-rule audit, and capital-70 gap.
 * Development seeds 1000-1039 only. Evaluation seeds stay closed.
 */
import { runWithinBankEpisode, type AdmissionRule, type AllocatorRule } from '../functions/src/engine/simulator/withinBankEpisode'
import { DEVELOPMENT_SEEDS, type WithinBankCondition } from '../functions/src/engine/simulator/withinBankWorld'
import type { InfoMode } from '../functions/src/engine/simulator/withinBankLearn'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { aggregateRatioInterval, bootstrapInterval, episodeFailureBound, formatInterval, mean, pairedInterval } from '../functions/src/engine/simulator/researchStats'

const SEEDS = DEVELOPMENT_SEEDS

type Spec = {
  mode: InfoMode
  admission: AdmissionRule
  allocator: AllocatorRule
  explore?: boolean
  openingZar?: number
  exposureCap?: number
  clockMarginHours?: number
  patienceHours?: number
  oracleCustomer?: boolean
  oracleRecovery?: boolean
  oracleCapacity?: boolean
  trace?: boolean
}

function run(condition: WithinBankCondition, spec: Spec) {
  return SEEDS.map((seed) => runWithinBankEpisode({ seed, condition, ...spec }))
}

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

const recorded: Array<Record<string, unknown>> = []

function reliability(rows: ReturnType<typeof run>) {
  const accepted = rows.reduce((sum, row) => sum + row.accepted, 0)
  const onTime = rows.reduce((sum, row) => sum + row.onTime, 0)
  const acceptedCount = rows.reduce((sum, row) => sum + row.acceptedCount, 0)
  const onTimeCount = rows.reduce((sum, row) => sum + row.onTimeCount, 0)
  const amountAgg = aggregateRatioInterval(rows.map((row) => ({ numerator: row.onTime, denominator: row.accepted })))
  const countAgg = aggregateRatioInterval(rows.map((row) => ({ numerator: row.onTimeCount, denominator: row.acceptedCount })))
  const failedAmount = rows.filter((row) => row.amountReliability + 1e-12 < 1).length
  return {
    aggregateAmount: accepted > 0 ? onTime / accepted : 0,
    aggregateCount: acceptedCount > 0 ? onTimeCount / acceptedCount : 0,
    meanAmount: mean(rows.map((row) => row.amountReliability)),
    meanCount: mean(rows.map((row) => row.countReliability)),
    aggregateAmountLcb: amountAgg.lo,
    aggregateCountLcb: countAgg.lo,
    meanAmountLcb: bootstrapInterval(rows.map((row) => row.amountReliability)).lo,
    meanCountLcb: bootstrapInterval(rows.map((row) => row.countReliability)).lo,
    zeroFailureAmount: amountAgg.zeroFailureSample,
    zeroFailureCount: countAgg.zeroFailureSample,
    episodeFailureUpper: episodeFailureBound(failedAmount, rows.length).upper,
    eps99: rows.filter((row) => row.amountReliability + 1e-12 >= 0.99).length,
    epsPerfect: rows.filter((row) => row.late + row.unfunded + row.outstanding <= 1e-9).length,
    accepted: mean(rows.map((row) => row.accepted)),
    onTime: mean(rows.map((row) => row.onTime)),
    late: mean(rows.map((row) => row.late)),
    unfunded: mean(rows.map((row) => row.unfunded)),
    refused: mean(rows.map((row) => row.refused)),
    deferred: mean(rows.map((row) => row.deferred)),
  }
}

function line(label: string, rows: ReturnType<typeof run>) {
  const rel = reliability(rows)
  recorded.push({
    label,
    accepted: rel.accepted,
    onTime: rel.onTime,
    late: rel.late,
    unfunded: rel.unfunded,
    refused: rel.refused,
    deferred: rel.deferred,
    aggregateAmount: rel.aggregateAmount,
    aggregateCount: rel.aggregateCount,
    meanAmount: rel.meanAmount,
    meanCount: rel.meanCount,
    aggregateAmountLcb: rel.aggregateAmountLcb,
    aggregateCountLcb: rel.aggregateCountLcb,
    meanAmountLcb: rel.meanAmountLcb,
    meanCountLcb: rel.meanCountLcb,
    zeroFailureAmount: rel.zeroFailureAmount,
    zeroFailureCount: rel.zeroFailureCount,
    episodeFailureUpper: rel.episodeFailureUpper,
    eps99: rel.eps99,
    epsPerfect: rel.epsPerfect,
    deployed: mean(rows.map((r) => r.capitalDeployed)),
    recovered: mean(rows.map((r) => r.capitalRecovered)),
    redeployed: mean(rows.map((r) => r.capitalRedeployed)),
    intra: mean(rows.map((r) => r.intradayTurns)),
    inter: mean(rows.map((r) => r.interdayTurns)),
  })
  write(
    `${label} | acc ${rel.accepted.toFixed(4)} on ${rel.onTime.toFixed(4)} late ${rel.late.toFixed(4)} unf ${rel.unfunded.toFixed(4)} ref ${rel.refused.toFixed(4)} def ${rel.deferred.toFixed(4)} aggAmt ${rel.aggregateAmount.toFixed(6)} aggCnt ${rel.aggregateCount.toFixed(6)} meanAmt ${rel.meanAmount.toFixed(6)} meanCnt ${rel.meanCount.toFixed(6)} aggAmtLCB ${rel.aggregateAmountLcb.toFixed(6)} aggCntLCB ${rel.aggregateCountLcb.toFixed(6)} meanAmtLCB ${rel.meanAmountLcb.toFixed(6)} meanCntLCB ${rel.meanCountLcb.toFixed(6)} zeroFailAmt ${rel.zeroFailureAmount ? 1 : 0} epsFailUpper ${rel.episodeFailureUpper.toFixed(3)} eps99 ${rel.eps99}/40 perfect ${rel.epsPerfect}/40 deployed ${mean(rows.map((r) => r.capitalDeployed)).toFixed(2)} recovered ${mean(rows.map((r) => r.capitalRecovered)).toFixed(2)} redeployed ${mean(rows.map((r) => r.capitalRedeployed)).toFixed(2)} intra ${mean(rows.map((r) => r.intradayTurns)).toFixed(3)} inter ${mean(rows.map((r) => r.interdayTurns)).toFixed(3)} refuseLiquid ${mean(rows.map((r) => r.refusedWithLiquidAmount)).toFixed(2)} unsettledDeploy ${mean(rows.map((r) => r.meanUnsettledAtDeploy)).toFixed(2)} inflightDeploy ${mean(rows.map((r) => r.meanInFlightAtDeploy)).toFixed(2)} predFalse ${mean(rows.map((r) => r.recoveryPredicateFalse)).toFixed(2)} overdue ${mean(rows.map((r) => r.overdueRecoveryCounted)).toFixed(2)}`
  )
}

write('1. Capital-coverage audit')
for (const condition of ['homogeneous', 'strong-heterogeneity'] as WithinBankCondition[]) {
  const rows = run(condition, { mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true, trace: true })
  line(`${condition} commitment-safe`, rows)
  const sample = rows[0]!
  write(`  seed 1000 admission traces ${sample.admissionTraces.length}`)
  for (const trace of sample.admissionTraces.slice(0, 8)) {
    write(
      `  c${trace.cycle}h${trace.hour} ${trace.invoiceId} amt ${trace.amount} acc ${trace.accepted} liquid ${trace.liquid.toFixed(1)} inflight ${trace.inFlight.toFixed(1)} unfunded ${trace.unfundedBook.toFixed(1)} unsettled ${trace.unsettledObligations.toFixed(1)} recCounted ${trace.recoveriesCounted.toFixed(1)} predFalse ${trace.recoveryPredicateFalse} capitalOk ${trace.capitalOk}`
    )
  }
}

write('\n2. Exposure versus obligations, strong cap 30 CF')
line('strong cap30 CF', run('strong-heterogeneity', { mode: 'path', admission: 'exposure-cap', allocator: 'customer-first', explore: false, exposureCap: 30 }))
line('strong cap26 CF', run('strong-heterogeneity', { mode: 'path', admission: 'exposure-cap', allocator: 'customer-first', explore: false, exposureCap: 26 }))
line('strong cap30 rec', run('strong-heterogeneity', { mode: 'path', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, exposureCap: 30 }))

write('\n3. One-turn and recycling policies, strong capital 30')
line('cap30 CF refuse', run('strong-heterogeneity', { mode: 'path', admission: 'exposure-cap', allocator: 'customer-first', explore: false, exposureCap: 30 }))
line('cap30 CF defer6', run('strong-heterogeneity', { mode: 'path', admission: 'exposure-defer', allocator: 'customer-first', explore: false, exposureCap: 30, patienceHours: 6 }))
line('cap30 CF defer12', run('strong-heterogeneity', { mode: 'path', admission: 'exposure-defer', allocator: 'customer-first', explore: false, exposureCap: 30, patienceHours: 12 }))
line('recycle CF margin2', run('strong-heterogeneity', { mode: 'path', admission: 'recycle-safe', allocator: 'customer-first', explore: false, clockMarginHours: 2 }))
line('recycle rec margin2', run('strong-heterogeneity', { mode: 'path', admission: 'recycle-safe', allocator: 'recovery-aware', explore: true, clockMarginHours: 2 }))
line('clair recycle CF margin2', run('strong-heterogeneity', { mode: 'clairvoyant-current', admission: 'recycle-safe', allocator: 'customer-first', explore: false, clockMarginHours: 2 }))
line('clair cap30 CF', run('strong-heterogeneity', { mode: 'clairvoyant-current', admission: 'exposure-cap', allocator: 'customer-first', explore: false, exposureCap: 30 }))

write('\n4. Capital-70 gap and finer caps')
for (const capital of [30, 45, 70, 90]) {
  for (const cap of [26, 30, 32, 34, 36, 40, 45, 50, 55, 60, 70, 80]) {
    line(`k${capital} path CF cap ${cap}`, run('strong-heterogeneity', { mode: 'path', admission: 'exposure-cap', allocator: 'customer-first', explore: false, openingZar: capital, exposureCap: cap }))
    line(`k${capital} clair CF cap ${cap}`, run('strong-heterogeneity', { mode: 'clairvoyant-current', admission: 'exposure-cap', allocator: 'customer-first', explore: false, openingZar: capital, exposureCap: cap }))
  }
  line(`k${capital} path recycle CF`, run('strong-heterogeneity', { mode: 'path', admission: 'recycle-safe', allocator: 'customer-first', explore: false, openingZar: capital, clockMarginHours: 2 }))
  line(`k${capital} clair recycle CF`, run('strong-heterogeneity', { mode: 'clairvoyant-current', admission: 'recycle-safe', allocator: 'customer-first', explore: false, openingZar: capital, clockMarginHours: 2 }))
}

write('\n5. Oracle decomposition at capital 70, cap 60 CF')
const base = { mode: 'path' as InfoMode, admission: 'exposure-cap' as AdmissionRule, allocator: 'customer-first' as AllocatorRule, explore: false, openingZar: 70, exposureCap: 60 }
line('learned', run('strong-heterogeneity', base))
line('oracle customer', run('strong-heterogeneity', { ...base, oracleCustomer: true }))
line('oracle recovery', run('strong-heterogeneity', { ...base, oracleRecovery: true }))
line('oracle capacity', run('strong-heterogeneity', { ...base, oracleCapacity: true }))
line('oracle customer+recovery', run('strong-heterogeneity', { ...base, oracleCustomer: true, oracleRecovery: true }))
line('oracle all', run('strong-heterogeneity', { ...base, oracleCustomer: true, oracleRecovery: true, oracleCapacity: true }))
line('clairvoyant', run('strong-heterogeneity', { ...base, mode: 'clairvoyant-current' }))
line('learned cap 30', run('strong-heterogeneity', { ...base, exposureCap: 30 }))
line('clair cap 30', run('strong-heterogeneity', { ...base, mode: 'clairvoyant-current', exposureCap: 30 }))
line('learned no cap recycle', run('strong-heterogeneity', { mode: 'path', admission: 'recycle-safe', allocator: 'customer-first', explore: false, openingZar: 70, clockMarginHours: 2 }))
line('clair no cap recycle', run('strong-heterogeneity', { mode: 'clairvoyant-current', admission: 'recycle-safe', allocator: 'customer-first', explore: false, openingZar: 70, clockMarginHours: 2 }))

write('\n6. Homogeneous capital turns')
for (const capital of [30, 45, 70]) {
  line(`homog k${capital} cap30 rec`, run('homogeneous', { mode: 'path', admission: 'exposure-cap', allocator: 'recovery-aware', explore: true, openingZar: capital, exposureCap: 30 }))
  line(`homog k${capital} safe rec`, run('homogeneous', { mode: 'path', admission: 'commitment-safe', allocator: 'recovery-aware', explore: true, openingZar: capital }))
  line(`homog k${capital} recycle rec`, run('homogeneous', { mode: 'path', admission: 'recycle-safe', allocator: 'recovery-aware', explore: true, openingZar: capital, clockMarginHours: 2 }))
}

write('\n7. Paired recycle versus cap 30, strong capital 30 and 70')
for (const capital of [30, 70]) {
  const cap = run('strong-heterogeneity', { mode: 'path', admission: 'exposure-cap', allocator: 'customer-first', explore: false, openingZar: capital, exposureCap: 30 })
  const recycle = run('strong-heterogeneity', { mode: 'path', admission: 'recycle-safe', allocator: 'customer-first', explore: false, openingZar: capital, clockMarginHours: 2 })
  const defer = run('strong-heterogeneity', { mode: 'path', admission: 'exposure-defer', allocator: 'customer-first', explore: false, openingZar: capital, exposureCap: 30, patienceHours: 12 })
  write(`k${capital} recycle-cap on-time ${formatInterval(pairedInterval(recycle.map((row, i) => row.onTime - cap[i]!.onTime)))}`)
  write(`k${capital} defer-cap on-time ${formatInterval(pairedInterval(defer.map((row, i) => row.onTime - cap[i]!.onTime)))}`)
}

write('\n8. Representative traces, strong seed 1000 capital 30 and 70')
for (const spec of [
  { name: 'cap30 CF k30', openingZar: 30, admission: 'exposure-cap' as AdmissionRule, exposureCap: 30 },
  { name: 'defer12 CF k30', openingZar: 30, admission: 'exposure-defer' as AdmissionRule, exposureCap: 30, patienceHours: 12 },
  { name: 'recycle CF k30', openingZar: 30, admission: 'recycle-safe' as AdmissionRule, clockMarginHours: 2 },
  { name: 'cap30 CF k70', openingZar: 70, admission: 'exposure-cap' as AdmissionRule, exposureCap: 30 },
  { name: 'cap60 CF k70', openingZar: 70, admission: 'exposure-cap' as AdmissionRule, exposureCap: 60 },
  { name: 'recycle CF k70', openingZar: 70, admission: 'recycle-safe' as AdmissionRule, clockMarginHours: 2 },
]) {
  const row = runWithinBankEpisode({
    seed: 1000,
    condition: 'strong-heterogeneity',
    mode: 'path',
    allocator: 'customer-first',
    explore: false,
    trace: true,
    ...spec,
  })
  write(`${spec.name} acc ${row.accepted} on ${row.onTime} rel ${row.amountReliability.toFixed(6)} refused ${row.refused} deferred ${row.deferred} deployed ${row.capitalDeployed} recovered ${row.capitalRecovered}`)
  for (const trace of row.admissionTraces.filter((item) => !item.accepted).slice(0, 4)) {
    write(`  refuse c${trace.cycle}h${trace.hour} ${trace.invoiceId} amt ${trace.amount} liquid ${trace.liquid.toFixed(1)} unsettled ${trace.unsettledObligations.toFixed(1)} inflight ${trace.inFlight.toFixed(1)} capitalOk ${trace.capitalOk} exposureOk ${trace.exposureOk}`)
  }
  for (const trace of row.traces.slice(0, 4)) {
    write(`  fund c${trace.cycle}h${trace.hour} ${trace.invoiceId} -> ${trace.pathId} amt ${trace.amount} liquid ${trace.liquidBefore.toFixed(1)}`)
  }
}

const resultsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'research', 'results')
mkdirSync(resultsDir, { recursive: true })
writeFileSync(
  join(resultsDir, 'recycling.json'),
  JSON.stringify(
    {
      seeds: '1000-1039',
      evaluationSeedsClosed: true,
      reliabilityEstimand: {
        aggregate: 'total on-time / total accepted, bootstrapped by resampling complete episodes',
        meanEpisode: 'mean of episode-level ratios, labelled separately',
        originalReleaseLcb: '76fa67aa published amtLCB/cntLCB were bootstrap lower bounds of mean episode reliability, not aggregate reliability',
      },
      rows: recorded,
    },
    null,
    2
  )
)
