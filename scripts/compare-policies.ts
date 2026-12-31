/**
 * Reproduce the historical held-out policy comparison table.
 * Soft Actor-Critic uses the frozen live weights. Production does not train.
 *
 * After the simulator paid today's demand from cash on hand, default openings
 * left almost no gap between policies. The historical comparison uses scarce
 * operating float, the documented hold-out window, and unseen seeds.
 * Policy B is a threshold heuristic. The 20.7% result is retained as a
 * historical simulator figure until the paired re-evaluation is complete.
 *
 *   pnpm compare
 */
import { runEpisode } from '../functions/src/engine/simulator/corridorSim'
import { policy0, policyA, policyB, policyC } from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'

const SEEDS = Array.from({ length: 200 }, (_, index) => 1000 + index)
const START = '2026-12-13'
const CYCLES = 8
const FLOAT_REGIME = 'tight' as const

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
      floatRegime: FLOAT_REGIME,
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
const policyBScore = rows[2]?.settled || 0
const trainedScore = rows[3]?.settled || 0
const gain = policyBScore > 0 ? (trainedScore - policyBScore) / policyBScore : 0

process.stdout.write(
  [
    `Held-out seeds ${SEEDS[0]}-${SEEDS[SEEDS.length - 1]}; start ${START}; ${CYCLES} cycles; scarce operating float`,
    'policy | settled/capital | failed | refunds',
    ...rows.map(
      (row) =>
        `${row.policy} | ${row.settled.toFixed(3)} ± ${row.spread.toFixed(3)} | ${row.failed.toFixed(2)} | ${row.refunds.toFixed(2)}`
    ),
    `relative improvement vs Policy B | ${(gain * 100).toFixed(1)}%`,
    '',
  ].join('\n')
)
