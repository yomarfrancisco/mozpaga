/**
 * Reproduce the held-out policy comparison table.
 * Soft Actor-Critic uses the frozen live weights. Production does not train.
 *
 *   pnpm compare
 */
import { runEpisode } from '../functions/src/engine/simulator/corridorSim'
import { policy0, policyA, policyB, policyC } from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'

const SEEDS = [11, 12, 13, 14, 15, 16]
const START = '2026-12-01'
const CYCLES = 8

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

function sd(values: number[]): number {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length))
}

function score(name: string, choose: Parameters<typeof runEpisode>[0]['choose']) {
  const episodes = SEEDS.map((seed) =>
    runEpisode({
      seed,
      startDate: START,
      cycles: CYCLES,
      choose,
    })
  )
  const settled = episodes.map((episode) => episode.settledOnTime / Math.max(1, episode.committedCapital))
  return {
    policy: name,
    settled: mean(settled),
    spread: sd(settled),
    failed: mean(episodes.map((episode) => episode.failedAttempts)),
    refunds: mean(episodes.map((episode) => episode.refunds)),
  }
}

const rows = [
  score('0', policy0),
  score('A', policyA),
  score('B', policyB),
  score(`C (${LIVE_SAC_WEIGHTS.version})`, policyC(LIVE_SAC_WEIGHTS, () => 0.3)),
]

process.stdout.write(
  [
    `Held-out seeds ${SEEDS.join(', ')}; start ${START}; ${CYCLES} cycles`,
    'policy | settled/capital | failed | refunds',
    ...rows.map(
      (row) =>
        `${row.policy} | ${row.settled.toFixed(3)} ± ${row.spread.toFixed(3)} | ${row.failed.toFixed(2)} | ${row.refunds.toFixed(2)}`
    ),
    '',
  ].join('\n')
)
