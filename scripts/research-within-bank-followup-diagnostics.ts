/**
 * Remaining diagnostics for the within-bank follow-up.
 * Development seeds 1000-1039 only.
 *
 *   pnpm exec tsx scripts/research-within-bank-followup-diagnostics.ts
 */
import { dayPhysicalBoundForSeed, runWithinBankEpisode } from '../functions/src/engine/simulator/withinBankEpisode'
import {
  DEVELOPMENT_SEEDS,
  WITHIN_BANK_CYCLES,
  WITHIN_BANK_START,
  worldFor,
  type WithinBankCondition,
} from '../functions/src/engine/simulator/withinBankWorld'
import type { InfoMode, MemoryMode } from '../functions/src/engine/simulator/withinBankLearn'
import { formatInterval, mean, pairedInterval, wilsonInterval } from '../functions/src/engine/simulator/researchStats'

const SEEDS = DEVELOPMENT_SEEDS

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function run(
  condition: WithinBankCondition,
  spec: {
    mode: InfoMode
    allocator?: 'customer-first' | 'recovery-aware'
    explore?: boolean
    memory?: MemoryMode
    admission?: 'accept-all' | 'commitment-safe'
    trace?: boolean
  }
) {
  return SEEDS.map((seed) =>
    runWithinBankEpisode({
      seed,
      condition,
      mode: spec.mode,
      allocator: spec.allocator ?? 'recovery-aware',
      explore: spec.explore,
      memory: spec.memory,
      admission: spec.admission ?? 'accept-all',
      trace: spec.trace,
    })
  )
}

write('Diagnostics. Development seeds 1000-1039. Evaluation seeds closed.')
write('')

write('A. Full paired interactions')
for (const condition of ['strong-heterogeneity', 'favouritism-switch', 'sparse-observations', 'stochastic-clocks'] as WithinBankCondition[]) {
  const cells: Record<string, ReturnType<typeof run>> = {}
  for (const mode of ['bank', 'path'] as InfoMode[]) {
    for (const allocator of ['customer-first', 'recovery-aware'] as const) {
      for (const explore of [false, true]) {
        cells[`${mode}|${allocator}|${explore}`] = run(condition, { mode, allocator, explore })
      }
    }
  }
  const on = (key: string, i: number) => cells[key]![i]!.onTime
  const pathInfoNo = SEEDS.map((_, i) => on('path|customer-first|false', i) - on('bank|customer-first|false', i))
  const pathInfoRecNo = SEEDS.map((_, i) => on('path|recovery-aware|false', i) - on('bank|recovery-aware|false', i))
  const recPathNo = SEEDS.map((_, i) => on('path|recovery-aware|false', i) - on('path|customer-first|false', i))
  const recBankNo = SEEDS.map((_, i) => on('bank|recovery-aware|false', i) - on('bank|customer-first|false', i))
  const expPathCf = SEEDS.map((_, i) => on('path|customer-first|true', i) - on('path|customer-first|false', i))
  const expBankCf = SEEDS.map((_, i) => on('bank|customer-first|true', i) - on('bank|customer-first|false', i))
  const infoXrank = SEEDS.map((_, i) => pathInfoRecNo[i]! - pathInfoNo[i]!)
  const rankXexp = SEEDS.map(
    (_, i) =>
      on('path|recovery-aware|true', i) -
      on('path|recovery-aware|false', i) -
      (on('path|customer-first|true', i) - on('path|customer-first|false', i))
  )
  const three = SEEDS.map((_, i) => {
    const pathRecExp = on('path|recovery-aware|true', i) - on('path|recovery-aware|false', i)
    const pathCfExp = on('path|customer-first|true', i) - on('path|customer-first|false', i)
    const bankRecExp = on('bank|recovery-aware|true', i) - on('bank|recovery-aware|false', i)
    const bankCfExp = on('bank|customer-first|true', i) - on('bank|customer-first|false', i)
    return pathRecExp - pathCfExp - (bankRecExp - bankCfExp)
  })
  write(condition)
  write(`  path-info | recovery-aware | noexplore ${formatInterval(pairedInterval(pathInfoRecNo))}`)
  write(`  recovery rank | bank | noexplore ${formatInterval(pairedInterval(recBankNo))}`)
  write(`  exploration | path | customer-first ${formatInterval(pairedInterval(expPathCf))}`)
  write(`  exploration | bank | customer-first ${formatInterval(pairedInterval(expBankCf))}`)
  write(`  interaction path-info x recovery-rank, noexplore ${formatInterval(pairedInterval(infoXrank))}`)
  write(`  interaction recovery-rank x exploration, path ${formatInterval(pairedInterval(rankXexp))}`)
  write(`  three-way path-info x rank x exploration ${formatInterval(pairedInterval(three))}`)
}
write('')

write('B. Bound derivation')
const world = worldFor('strong-heterogeneity')
write(`bank pools ${world.banks.map((bank) => bank.poolNominal).join('+')} = ${world.banks.reduce((sum, bank) => sum + bank.poolNominal, 0)}`)
write(`path access ${world.paths.map((path) => path.accessNominal).join('+')} = ${world.paths.reduce((sum, path) => sum + path.accessNominal, 0)}`)
write(`receiving caps ${world.resources.filter((row) => row.kind === 'receivingAccount').map((row) => `${row.id}:${row.dailyCap}`).join(', ')}`)
write(`mean bound ${mean(SEEDS.map((seed) => dayPhysicalBoundForSeed(seed, 'strong-heterogeneity'))).toFixed(2)}`)
write(`seed 1000 bound ${dayPhysicalBoundForSeed(1000, 'strong-heterogeneity').toFixed(2)}`)
write(`if every banking day bound at 60, ceiling = ${5 * 60}`)
write(`mean daily bound ${ (mean(SEEDS.map((seed) => dayPhysicalBoundForSeed(seed, 'strong-heterogeneity'))) / 5).toFixed(2)}`)
write('')

write('C. Clairvoyant ranking and learned overshoot')
for (const condition of ['strong-heterogeneity', 'path-diversity-3', 'path-diversity-4', 'stochastic-clocks', 'favouritism-switch'] as WithinBankCondition[]) {
  const clairCf = run(condition, { mode: 'clairvoyant-current', allocator: 'customer-first', explore: false })
  const clairRec = run(condition, { mode: 'clairvoyant-current', allocator: 'recovery-aware', explore: false })
  const learned = run(condition, { mode: 'path', allocator: 'recovery-aware', explore: true })
  const offlineCf = run(condition, { mode: 'offline-day', allocator: 'customer-first', explore: false })
  const offlineRec = run(condition, { mode: 'offline-day', allocator: 'recovery-aware', explore: false })
  const overshoot = learned.filter((row, i) => row.onTime > clairCf[i]!.onTime + 1e-9).length
  const overshootRec = learned.filter((row, i) => row.onTime > clairRec[i]!.onTime + 1e-9).length
  write(
    `${condition} clairCF ${mean(clairCf.map((r) => r.onTime)).toFixed(2)} clairRec ${mean(clairRec.map((r) => r.onTime)).toFixed(2)} learned ${mean(learned.map((r) => r.onTime)).toFixed(2)} offlineCF ${mean(offlineCf.map((r) => r.onTime)).toFixed(2)} offlineRec ${mean(offlineRec.map((r) => r.onTime)).toFixed(2)} learned>clairCF ${overshoot}/40 learned>clairRec ${overshootRec}/40 bound ${mean(SEEDS.map((seed) => dayPhysicalBoundForSeed(seed, condition))).toFixed(2)} reuse learned ${mean(learned.map((r) => r.reuse)).toFixed(2)} reuse clairRec ${mean(clairRec.map((r) => r.reuse)).toFixed(2)}`
  )
}
write('')

write('D. Adaptive hierarchical under customer-first, no exploration')
for (const condition of ['weak-heterogeneity', 'strong-heterogeneity', 'sparse-observations', 'stochastic-clocks'] as WithinBankCondition[]) {
  const bank = run(condition, { mode: 'bank', allocator: 'customer-first', explore: false })
  const path = run(condition, { mode: 'path', allocator: 'customer-first', explore: false })
  const hier = run(condition, { mode: 'hierarchical', allocator: 'customer-first', explore: false })
  const adaptive = run(condition, { mode: 'hierarchical-adaptive', allocator: 'customer-first', explore: false })
  write(
    `${condition} bank ${mean(bank.map((r) => r.onTime)).toFixed(2)} path ${mean(path.map((r) => r.onTime)).toFixed(2)} hier ${mean(hier.map((r) => r.onTime)).toFixed(2)} adaptive ${mean(adaptive.map((r) => r.onTime)).toFixed(2)} adaptive-path ${formatInterval(pairedInterval(adaptive.map((r, i) => r.onTime - path[i]!.onTime)))} adaptive-hier ${formatInterval(pairedInterval(adaptive.map((r, i) => r.onTime - hier[i]!.onTime)))}`
  )
}
write('')

write('E. Non-stationary detection, settlement lost, noise')
function detectDelay(rows: ReturnType<typeof run>, afterCycle: number, predicate: (est: Record<string, { customerHours: number; recoveryHours: number }>) => boolean) {
  return mean(
    rows.map((row) => {
      for (let cycle = afterCycle; cycle < row.cycleEstimates.length; cycle++) {
        if (predicate(row.cycleEstimates[cycle]!)) return cycle - afterCycle
      }
      return row.cycleEstimates.length - afterCycle
    })
  )
}
for (const memory of ['all', 'recent12', 'adaptive'] as MemoryMode[]) {
  const fav = run('favouritism-switch', { mode: 'path', allocator: 'recovery-aware', explore: true, memory })
  const delay = detectDelay(fav, 4, (est) => (est.a2?.customerHours ?? 99) + 1e-9 < (est.a1?.customerHours ?? 0))
  const post = mean(fav.map((row) => row.cycleOnTime.slice(4).reduce((sum, value) => sum + value, 0)))
  write(`favouritism ${memory} detectDelay ${delay.toFixed(2)} postSwitchOnTime ${post.toFixed(2)} maeLate ${mean(fav.map((r) => r.learningMaeLate)).toFixed(2)}`)
}
for (const memory of ['all', 'recent12', 'adaptive'] as MemoryMode[]) {
  const sib = run('sibling-switch', { mode: 'path', allocator: 'recovery-aware', explore: true, memory })
  const delay = detectDelay(sib, 4, (est) => (est.a2?.customerHours ?? 99) + 1e-9 < (est.a1?.customerHours ?? 0) + 2)
  const post = mean(sib.map((row) => row.cycleOnTime.slice(4).reduce((sum, value) => sum + value, 0)))
  write(`sibling ${memory} detectDelay ${delay.toFixed(2)} postSwitchOnTime ${post.toFixed(2)}`)
}
for (const memory of ['all', 'recent12', 'adaptive'] as MemoryMode[]) {
  const shock = run('bank-shock', { mode: 'path', allocator: 'recovery-aware', explore: true, memory })
  const delay = detectDelay(shock, 3, (est) => (est.a1?.customerHours ?? 0) > 10 && (est.b1?.customerHours ?? 99) < 10)
  const post = mean(shock.map((row) => row.cycleOnTime.slice(3).reduce((sum, value) => sum + value, 0)))
  write(`bank-shock ${memory} detectDelay ${delay.toFixed(2)} postShockOnTime ${post.toFixed(2)} a1cust ${mean(shock.map((r) => r.cycleEstimates[5]?.a1?.customerHours ?? 0)).toFixed(2)} b1cust ${mean(shock.map((r) => r.cycleEstimates[5]?.b1?.customerHours ?? 0)).toFixed(2)}`)
}
for (const memory of ['all', 'recent12', 'adaptive'] as MemoryMode[]) {
  const rec = run('shock-recovery', { mode: 'path', allocator: 'recovery-aware', explore: true, memory })
  const during = mean(rec.map((row) => row.cycleOnTime.slice(3, 5).reduce((sum, value) => sum + value, 0)))
  const after = mean(rec.map((row) => row.cycleOnTime.slice(5).reduce((sum, value) => sum + value, 0)))
  write(`shock-recovery ${memory} during ${during.toFixed(2)} after ${after.toFixed(2)}`)
}
const stationary = run('strong-heterogeneity', { mode: 'path', allocator: 'recovery-aware', explore: true, memory: 'all' })
for (const memory of ['all', 'recent12', 'adaptive'] as MemoryMode[]) {
  const noisy = run('stochastic-clocks', { mode: 'path', allocator: 'recovery-aware', explore: true, memory })
  write(`noise ${memory} stochastic onTime ${mean(noisy.map((r) => r.onTime)).toFixed(2)} mae ${mean(noisy.map((r) => r.learningMae)).toFixed(2)}`)
}
write(`stationary strong all-history ${mean(stationary.map((r) => r.onTime)).toFixed(2)}`)
const gradual = run('gradual-deterioration', { mode: 'path', allocator: 'recovery-aware', explore: true, memory: 'all' })
write(`gradual all-history ${mean(gradual.map((r) => r.onTime)).toFixed(2)} cycleOnTime ${gradual[0] ? mean(gradual.map((r) => r.cycleOnTime[1] ?? 0)).toFixed(1) : ''} -> ${mean(gradual.map((r) => r.cycleOnTime[7] ?? 0)).toFixed(1)}`)
write('')

write('F. Commercial failed attempts and rare-failure uncertainty')
for (const condition of ['strong-heterogeneity', 'favouritism-switch', 'sparse-observations', 'stochastic-clocks', 'weak-heterogeneity'] as WithinBankCondition[]) {
  const row = run(condition, { mode: 'path', allocator: 'recovery-aware', explore: true, admission: 'commitment-safe' })
  const reliable = row.filter((item) => item.amountReliability + 1e-9 >= 0.9 && (item.accepted <= 0 || item.unfunded / item.accepted <= 0.1 + 1e-9)).length
  const anyMiss = row.filter((item) => item.amountReliability + 1e-9 < 1).length
  const wilson = wilsonInterval(reliable, row.length)
  write(
    `${condition} onTime ${mean(row.map((r) => r.onTime)).toFixed(2)} rel ${mean(row.map((r) => r.amountReliability)).toFixed(3)} failedAttempts ${mean(row.map((r) => r.failedAttempts)).toFixed(2)} anyMiss ${anyMiss}/40 reliable ${reliable}/40 wilson [${wilson.lo.toFixed(3)}, ${wilson.hi.toFixed(3)}] late ${mean(row.map((r) => r.late)).toFixed(2)}`
  )
}
write('')

write('G. Stochastic traces seed 1000, later decisions')
for (const spec of [
  { mode: 'bank' as InfoMode, allocator: 'recovery-aware' as const, explore: true },
  { mode: 'path' as InfoMode, allocator: 'recovery-aware' as const, explore: true },
  { mode: 'path' as InfoMode, allocator: 'recovery-aware' as const, explore: false },
]) {
  const row = runWithinBankEpisode({ seed: 1000, condition: 'stochastic-clocks', ...spec, trace: true })
  write(`${spec.mode} ${spec.allocator} explore=${spec.explore} onTime ${row.onTime} reuse ${row.reuse.toFixed(1)} paths ${JSON.stringify(row.pathFunded)}`)
  for (const trace of row.traces.filter((item) => item.cycle >= 2).slice(0, 8)) {
    write(`  c${trace.cycle}h${trace.hour} ${trace.invoiceId} -> ${trace.pathId} amt ${trace.amount} cust ${trace.customerEst.toFixed(1)} rec ${trace.recoveryEst.toFixed(1)}`)
  }
}
write('')

write('H. Diversity decomposition')
for (const condition of ['strong-heterogeneity', 'path-clone-3', 'path-diversity-3', 'path-diversity-4'] as WithinBankCondition[]) {
  const none = run(condition, { mode: 'none', allocator: 'recovery-aware', explore: true })
  const pathNoLearnExplore = run(condition, { mode: 'none', allocator: 'recovery-aware', explore: true })
  const pathLearnNoExplore = run(condition, { mode: 'path', allocator: 'recovery-aware', explore: false })
  const pathLearnExplore = run(condition, { mode: 'path', allocator: 'recovery-aware', explore: true })
  const clair = run(condition, { mode: 'clairvoyant-current', allocator: 'recovery-aware', explore: false })
  write(
    `${condition} none ${mean(none.map((r) => r.onTime)).toFixed(2)} pathNoExplore ${mean(pathLearnNoExplore.map((r) => r.onTime)).toFixed(2)} pathExplore ${mean(pathLearnExplore.map((r) => r.onTime)).toFixed(2)} clair ${mean(clair.map((r) => r.onTime)).toFixed(2)} exploreCost ${formatInterval(pairedInterval(pathLearnExplore.map((r, i) => r.onTime - pathLearnNoExplore[i]!.onTime)))}`
  )
  void pathNoLearnExplore
}
write('')

write('I. Bank-max cold start numeric')
const strongPath = runWithinBankEpisode({ seed: 1000, condition: 'strong-heterogeneity', mode: 'path', allocator: 'recovery-aware', explore: true })
write(`seed1000 path estimates after episode not stored; bank max customer on strong is min clocks: a1 6h vs a2 16h`)
write(`if unseen a2 inherits bank max delivery it is treated as 6h, same as a1, until a direct observation arrives`)
write(`seed1000 path onTime ${strongPath.onTime} funded ${JSON.stringify(strongPath.pathFunded)}`)
