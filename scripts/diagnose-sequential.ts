/**
 * Diagnose why sequential deployment currently leads under scarce float.
 * Uses the paired framework and the regression seeds 1000-1199.
 * Training-order selection uses seeds 2000-2099 only.
 *
 *   pnpm exec tsx scripts/diagnose-sequential.ts
 */
import {
  defaultPaths,
  runEpisode,
  type SimPath,
  type UnsettledCause,
} from '../functions/src/engine/simulator/corridorSim'
import {
  policyA,
  policyAdaptiveSequential,
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
  policySequential,
  policySequentialOrder,
  withFixedReserve,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'

const REGRESSION_SEEDS = Array.from({ length: 200 }, (_, index) => 1000 + index)
const TRAINING_SEEDS = Array.from({ length: 100 }, (_, index) => 2000 + index)
const START = '2026-12-13'
const CYCLES = 8

type Choose = Parameters<typeof runEpisode>[0]['choose']

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

function sd(values: number[]): number {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length))
}

function interval(values: number[]): string {
  const m = mean(values)
  const half = 1.96 * (sd(values) / Math.sqrt(Math.max(1, values.length)))
  return `${m.toFixed(2)} [${(m - half).toFixed(2)}, ${(m + half).toFixed(2)}]`
}

function permutations(ids: string[]): string[][] {
  if (ids.length <= 1) return [ids]
  return ids.flatMap((id, index) =>
    permutations(ids.filter((_, other) => other !== index)).map((rest) => [id, ...rest])
  )
}

function shuffled(ids: string[], seed: number): string[] {
  const out = [...ids]
  let t = seed >>> 0
  for (let i = out.length - 1; i > 0; i--) {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    const j = ((r ^ (r >>> 14)) >>> 0) % (i + 1)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

function runMany(
  seeds: number[],
  choose: Choose,
  extra: Partial<Parameters<typeof runEpisode>[0]> = {}
) {
  return seeds.map((seed) =>
    runEpisode({
      seed,
      startDate: START,
      cycles: extra.cycles ?? CYCLES,
      floatRegime: extra.floatRegime ?? 'tight',
      paired: true,
      routing: extra.routing ?? 'belief',
      sequentialOrder: extra.sequentialOrder,
      demandProfile: extra.demandProfile,
      paths: extra.paths,
      deliveryHours: extra.deliveryHours,
      forceRegime: extra.forceRegime,
      choose,
    })
  )
}

function summarise(name: string, episodes: ReturnType<typeof runMany>, baseline?: ReturnType<typeof runMany>) {
  const onTime = episodes.map((episode) => episode.settledOnTime)
  const vs = baseline
    ? episodes.map((episode, index) => episode.settledOnTime - baseline[index]!.settledOnTime)
    : onTime.map(() => 0)
  return {
    name,
    onTime: mean(onTime),
    onTimeText: interval(onTime),
    vsBest: baseline ? interval(vs) : 'baseline',
    failed: mean(episodes.map((episode) => episode.failedAttempts)),
    refunds: mean(episodes.map((episode) => episode.refunds)),
    terminal: mean(episodes.map((episode) => episode.terminalLiquidZar)),
    demand: mean(episodes.map((episode) => episode.demandByCycle.reduce((sum, value) => sum + value, 0))),
  }
}

function printRows(title: string, rows: ReturnType<typeof summarise>[]) {
  process.stdout.write(`\n${title}\n`)
  process.stdout.write('policy | on-time | vs strongest | failed | refunds | terminal | demand\n')
  for (const row of rows) {
    process.stdout.write(
      `${row.name} | ${row.onTimeText} | ${row.vsBest} | ${row.failed.toFixed(2)} | ${row.refunds.toFixed(2)} | ${row.terminal.toFixed(2)} | ${row.demand.toFixed(2)}\n`
    )
  }
}

function causeShare(episodes: ReturnType<typeof runMany>): Record<UnsettledCause, number> {
  const totals: Record<UnsettledCause, number> = {
    none: 0,
    unused_deployable: 0,
    reserve: 0,
    failed_attempts: 0,
    delayed_recovery: 0,
    bank_capacity: 0,
    unavailable_capital: 0,
    deadline: 0,
  }
  let unsettled = 0
  for (const episode of episodes) {
    for (const day of episode.unsettled) {
      unsettled += day.unsettled
      if (day.primaryCause !== 'none') totals[day.primaryCause] += day.unsettled
    }
  }
  for (const key of Object.keys(totals) as UnsettledCause[]) {
    totals[key] = unsettled > 0 ? totals[key] / unsettled : 0
  }
  return totals
}

function rawLoss(episodes: ReturnType<typeof runMany>) {
  const days = episodes.flatMap((episode) => episode.unsettled)
  return {
    unsettled: mean(episodes.map((episode) => episode.unsettled.reduce((sum, day) => sum + day.unsettled, 0))),
    reserved: mean(days.map((day) => day.reservedAtDecision)),
    unused: mean(days.map((day) => day.unusedFreeAtDeadline)),
    inflight: mean(days.map((day) => day.inFlightAtDeadline)),
    declined: mean(days.map((day) => day.declinedAmount)),
    failedDelivery: mean(days.map((day) => day.failedDeliveryAmount)),
    remainingCap: mean(days.map((day) => day.remainingCapacityAtDeadline)),
    late: mean(days.map((day) => day.lateOrMissingDelivery)),
  }
}

const paths = defaultPaths()
process.stdout.write('Default path priors\n')
for (const path of paths) {
  process.stdout.write(
    `${path.id} | capacity prior ${Math.exp(path.mu).toFixed(1)} | typical hours ${path.typicalHours} | squeeze ${path.zeta.join(',')}\n`
  )
}

const orders = permutations(['bank-a', 'bank-b', 'rail'])
const permutationRuns = orders.map((order) => ({
  order,
  episodes: runMany(REGRESSION_SEEDS, policySequentialOrder(order), {
    routing: 'sequential',
    sequentialOrder: order,
  }),
}))
const permutationScores = permutationRuns.map((row) => ({
  order: row.order.join(' > '),
  onTime: mean(row.episodes.map((episode) => episode.settledOnTime)),
}))
permutationScores.sort((a, b) => b.onTime - a.onTime)
const bestPerm = permutationRuns.find((row) => row.order.join(' > ') === permutationScores[0]!.order)!
const worstPerm = permutationRuns.find((row) => row.order.join(' > ') === permutationScores[permutationScores.length - 1]!.order)!

process.stdout.write('\nSequential permutations on regression seeds\n')
for (const row of permutationScores) {
  process.stdout.write(`${row.order} | ${row.onTime.toFixed(2)}\n`)
}
process.stdout.write(
  `best ${permutationScores[0]!.order} ${permutationScores[0]!.onTime.toFixed(2)}; worst ${permutationScores[permutationScores.length - 1]!.order} ${permutationScores[permutationScores.length - 1]!.onTime.toFixed(2)}; average ${mean(permutationScores.map((row) => row.onTime)).toFixed(2)}\n`
)

const trainingScores = orders.map((order) => ({
  order,
  onTime: mean(
    runMany(TRAINING_SEEDS, policySequentialOrder(order), {
      routing: 'sequential',
      sequentialOrder: order,
    }).map((episode) => episode.settledOnTime)
  ),
}))
trainingScores.sort((a, b) => b.onTime - a.onTime)
const trainedOrder = trainingScores[0]!.order
process.stdout.write(
  `\nTraining-only order from seeds 2000-2099: ${trainedOrder.join(' > ')} (${trainingScores[0]!.onTime.toFixed(2)})\n`
)

const randomEpisodes = REGRESSION_SEEDS.map((seed) => {
  const order = shuffled(['bank-a', 'bank-b', 'rail'], seed)
  return runEpisode({
    seed,
    startDate: START,
    cycles: CYCLES,
    floatRegime: 'tight',
    paired: true,
    routing: 'sequential',
    sequentialOrder: order,
    choose: policySequentialOrder(order),
  })
})
const adaptiveEpisodes = runMany(REGRESSION_SEEDS, policyAdaptiveSequential, { routing: 'sequential' })
const trainedEpisodes = runMany(REGRESSION_SEEDS, policySequentialOrder(trainedOrder), {
  routing: 'sequential',
  sequentialOrder: trainedOrder,
})

const strongest = bestPerm.episodes
printRows('Sequential family versus best permutation', [
  summarise('best permutation', bestPerm.episodes, strongest),
  summarise('worst permutation', worstPerm.episodes, strongest),
  summarise('default bank-a first', runMany(REGRESSION_SEEDS, policySequential, { routing: 'sequential', sequentialOrder: ['bank-a', 'bank-b', 'rail'] }), strongest),
  summarise('training-selected order', trainedEpisodes, strongest),
  summarise('random order', randomEpisodes, strongest),
  summarise('adaptive capacity order', adaptiveEpisodes, strongest),
])

const isolation: Array<{ name: string; routing: 'belief' | 'sequential'; choose: Choose; sequentialOrder?: string[] }> = [
  { name: 'seq + unrestricted', routing: 'sequential', choose: policySequential, sequentialOrder: ['bank-a', 'bank-b', 'rail'] },
  { name: 'seq + reserve 8', routing: 'sequential', choose: withFixedReserve(policySequential, 8), sequentialOrder: ['bank-a', 'bank-b', 'rail'] },
  { name: 'seq + Policy B capital', routing: 'sequential', choose: policyB, sequentialOrder: ['bank-a', 'bank-b', 'rail'] },
  { name: 'seq + SAC capital', routing: 'sequential', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3), sequentialOrder: ['bank-a', 'bank-b', 'rail'] },
  { name: 'Bayes + unrestricted', routing: 'belief', choose: policyBayesianUnrestricted },
  { name: 'Bayes + reserve 8', routing: 'belief', choose: withFixedReserve(policyBayesianUnrestricted, 8) },
  { name: 'Bayes + Policy A capital', routing: 'belief', choose: policyA },
  { name: 'Bayes + Policy B capital', routing: 'belief', choose: policyB },
  { name: 'Bayes + MPC capital', routing: 'belief', choose: policyMpc },
  { name: 'Bayes + SAC capital', routing: 'belief', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
]
const isolationRuns = isolation.map((row) => {
  process.stdout.write(`running ${row.name}\n`)
  return {
    ...row,
    episodes: runMany(REGRESSION_SEEDS, row.choose, { routing: row.routing, sequentialOrder: row.sequentialOrder }),
  }
})
const isolationBest = isolationRuns.reduce((best, row) =>
  mean(row.episodes.map((episode) => episode.settledOnTime)) > mean(best.episodes.map((episode) => episode.settledOnTime))
    ? row
    : best
)
printRows(
  'Routing and capital isolation',
  isolationRuns.map((row) => summarise(row.name, row.episodes, isolationBest.episodes))
)

process.stdout.write('\nUnsettled-demand accounts\n')
for (const row of [
  { name: 'seq unrestricted', episodes: isolationRuns[0]!.episodes },
  { name: 'Bayes unrestricted', episodes: isolationRuns[4]!.episodes },
  { name: 'Bayes Policy B', episodes: isolationRuns[7]!.episodes },
  { name: 'Bayes SAC', episodes: isolationRuns[9]!.episodes },
]) {
  const raw = rawLoss(row.episodes)
  const share = causeShare(row.episodes)
  process.stdout.write(
    `${row.name} | unsettled ${raw.unsettled.toFixed(2)} | reserved ${raw.reserved.toFixed(2)} | unused ${raw.unused.toFixed(2)} | inflight ${raw.inflight.toFixed(2)} | declined ${raw.declined.toFixed(2)} | late/missing ${raw.late.toFixed(2)} | remaining cap ${raw.remainingCap.toFixed(2)}\n`
  )
  process.stdout.write(
    `  causes unused ${(share.unused_deployable * 100).toFixed(1)}% reserve ${(share.reserve * 100).toFixed(1)}% failed ${(share.failed_attempts * 100).toFixed(1)}% delayed ${(share.delayed_recovery * 100).toFixed(1)}% bank ${(share.bank_capacity * 100).toFixed(1)}% capital ${(share.unavailable_capital * 100).toFixed(1)}% deadline ${(share.deadline * 100).toFixed(1)}%\n`
  )
}

function leadershipPaths(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 14, spreadHours: 3 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 6, spreadHours: 1.5 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(70), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, spreadHours: 2.5 },
  ]
}

function extraPaths(): SimPath[] {
  return [
    ...defaultPaths(),
    { id: 'bank-c', groupId: 'bank-c', accountId: 'zar', capGroup: null, mu: Math.log(60), rho: 0.82, sigma: 0.06, zeta: [0, -0.08, -0.16], typicalHours: 8, spreadHours: 2 },
  ]
}

const scenarios: Array<{ name: string; extra: Partial<Parameters<typeof runEpisode>[0]> }> = [
  { name: '8 cycles scarce', extra: {} },
  { name: '16 cycles scarce', extra: { cycles: 16 } },
  { name: '32 cycles scarce', extra: { cycles: 32 } },
  { name: 'heterogeneous payments', extra: { demandProfile: 'heterogeneous' } },
  { name: 'changed bank leadership', extra: { paths: leadershipPaths() } },
  { name: 'forced squeeze regime', extra: { forceRegime: 2 } },
  { name: 'varied delivery times', extra: { deliveryHours: 'varied' } },
  { name: 'four paths', extra: { paths: extraPaths() } },
]

process.stdout.write('\nHorizon and representativeness\n')
for (const scenario of scenarios) {
  process.stdout.write(`running ${scenario.name}\n`)
  const seq = runMany(REGRESSION_SEEDS, policySequential, {
    ...scenario.extra,
    routing: 'sequential',
    sequentialOrder: ['bank-a', 'bank-b', 'rail'],
  })
  const bayes = runMany(REGRESSION_SEEDS, policyBayesianUnrestricted, scenario.extra)
  const sac = runMany(REGRESSION_SEEDS, policyC(LIVE_SAC_WEIGHTS, () => 0.3), scenario.extra)
  const adaptive = runMany(REGRESSION_SEEDS, policyAdaptiveSequential, {
    ...scenario.extra,
    routing: 'sequential',
  })
  const best = [seq, bayes, sac, adaptive].reduce((winner, rows) =>
    mean(rows.map((episode) => episode.settledOnTime)) > mean(winner.map((episode) => episode.settledOnTime)) ? rows : winner
  )
  process.stdout.write(`\n${scenario.name}\n`)
  for (const [name, rows] of [
    ['sequential', seq],
    ['adaptive sequential', adaptive],
    ['Bayes unrestricted', bayes],
    ['SAC', sac],
  ] as const) {
    const summary = summarise(name, rows, best)
    process.stdout.write(
      `${summary.name} | ${summary.onTimeText} | vs best ${summary.vsBest} | terminal ${summary.terminal.toFixed(2)}\n`
    )
  }
}
