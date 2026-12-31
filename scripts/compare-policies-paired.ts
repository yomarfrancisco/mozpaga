/**
 * Paired held-out comparison.
 * Demand, bank shocks and message draws are independent of policy choice.
 * Historical `pnpm compare` remains the reproduction path for the 20.7% figure.
 *
 *   pnpm compare:paired
 */
import { runEpisode } from '../functions/src/engine/simulator/corridorSim'
import {
  policyA,
  policyB,
  policyC,
  policyMpc,
  policySequential,
} from '../functions/src/engine/control/policies'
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

function interval(values: number[]): { mean: number; low: number; high: number } {
  const m = mean(values)
  const half = 1.96 * (sd(values) / Math.sqrt(Math.max(1, values.length)))
  return { mean: m, low: m - half, high: m + half }
}

type PolicyRun = {
  name: string
  routing: 'belief' | 'sequential'
  choose: Parameters<typeof runEpisode>[0]['choose']
}

const policies: PolicyRun[] = [
  { name: '0 sequential / fixed', routing: 'sequential', choose: policySequential },
  { name: 'A Bayesian / fixed', routing: 'belief', choose: policyA },
  { name: 'B Bayesian / heuristic', routing: 'belief', choose: policyB },
  { name: 'B2 Bayesian / MPC', routing: 'belief', choose: policyMpc },
  {
    name: `C Bayesian / SAC ${LIVE_SAC_WEIGHTS.version}`,
    routing: 'belief',
    choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3),
  },
]

function run(policy: PolicyRun, seed: number) {
  return runEpisode({
    seed,
    startDate: START,
    cycles: CYCLES,
    floatRegime: FLOAT_REGIME,
    paired: true,
    routing: policy.routing,
    choose: policy.choose,
  })
}

const episodes = policies.map((policy) => SEEDS.map((seed) => run(policy, seed)))
const baseline = episodes[2]!

process.stdout.write(
  [
    `Paired seeds ${SEEDS[0]}-${SEEDS[SEEDS.length - 1]}; start ${START}; ${CYCLES} cycles; scarce operating float`,
    'Capital sources are reported separately. Settlement per capital uses proprietary ZAR plus reserve.',
    'policy | on-time | per working capital | failed | refunds | missed | net | vs B',
    ...policies.map((policy, index) => {
      const rows = episodes[index]!
      const perCapital = rows.map((episode) => episode.settledOnTime / Math.max(1, episode.capitalSources.proprietaryZar + episode.capitalSources.reserveZar))
      const vsB = rows.map((episode, seedIndex) => {
        const other = baseline[seedIndex]!
        const left = episode.settledOnTime / Math.max(1, episode.capitalSources.proprietaryZar + episode.capitalSources.reserveZar)
        const right = other.settledOnTime / Math.max(1, other.capitalSources.proprietaryZar + other.capitalSources.reserveZar)
        return left - right
      })
      const gap = interval(vsB)
      return [
        policy.name,
        mean(rows.map((episode) => episode.settledOnTime)).toFixed(2),
        mean(perCapital).toFixed(3),
        mean(rows.map((episode) => episode.failedAttempts)).toFixed(2),
        mean(rows.map((episode) => episode.refunds)).toFixed(2),
        mean(rows.map((episode) => episode.missedDeadlines)).toFixed(2),
        mean(rows.map((episode) => episode.netContribution)).toFixed(2),
        `${gap.mean.toFixed(3)} [${gap.low.toFixed(3)}, ${gap.high.toFixed(3)}]`,
      ].join(' | ')
    }),
    `example capital sources | proprietary ${episodes[0]![0]!.capitalSources.proprietaryZar} | reserve ${episodes[0]![0]!.capitalSources.reserveZar} | other ${episodes[0]![0]!.capitalSources.otherCurrency} | vault ${episodes[0]![0]!.capitalSources.vaultUsdc} | historical sum ${episodes[0]![0]!.capitalSources.historicalSum}`,
    '',
  ].join('\n')
)
