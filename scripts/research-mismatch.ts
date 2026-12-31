/**
 * Allocation-objective mismatch and capital-productivity follow-up.
 * Regression seeds 1000-1199. Does not change the production objective.
 *
 *   pnpm exec tsx scripts/research-mismatch.ts
 */
import {
  runEpisode,
  type EpisodeResult,
} from '../functions/src/engine/simulator/corridorSim'
import {
  policyAdaptiveSequential,
  policyBayesianUnrestricted,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'

const SEEDS = Array.from({ length: 200 }, (_, index) => 1000 + index)
const START = '2026-12-13'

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

function remainingCapacity(episode: EpisodeResult): number {
  return mean(episode.unsettled.map((row) => row.remainingCapacityAtDeadline))
}

function unusedFree(episode: EpisodeResult): number {
  return mean(episode.unsettled.map((row) => row.unusedFreeAtDeadline))
}

function inFlight(episode: EpisodeResult): number {
  return mean(episode.unsettled.map((row) => row.inFlightAtDeadline))
}

function reserved(episode: EpisodeResult): number {
  return mean(episode.unsettled.map((row) => row.reservedAtDecision))
}

function report(name: string, episodes: EpisodeResult[]) {
  const onTime = episodes.map((episode) => episode.settledOnTime)
  const perCapital = episodes.map((episode) => episode.capitalUtilisation)
  const hours = episodes.map((episode) => episode.capitalHours)
  const hoursPerSettled = episodes.map((episode) =>
    episode.settledOnTime > 0 ? episode.capitalHours / episode.settledOnTime : 0
  )
  process.stdout.write(
    [
      name,
      interval(onTime),
      interval(perCapital),
      mean(hours).toFixed(1),
      mean(hoursPerSettled).toFixed(2),
      mean(episodes.map((episode) => episode.sameDayReuse)).toFixed(2),
      mean(episodes.map(remainingCapacity)).toFixed(1),
      mean(episodes.map(unusedFree)).toFixed(2),
      mean(episodes.map(inFlight)).toFixed(2),
      mean(episodes.map(reserved)).toFixed(2),
      mean(episodes.map((episode) => episode.failedAttempts)).toFixed(2),
      mean(episodes.map((episode) => episode.refunds)).toFixed(2),
      mean(
        episodes.map((episode) => {
          const total = Object.values(episode.amountByPath).reduce((sum, value) => sum + value, 0)
          return total > 0 ? (episode.amountByPath['bank-a'] || 0) / total : 0
        })
      ).toFixed(3),
    ].join(' | ') + '\n'
  )
}

const policies = [
  { name: 'adaptive capacity', routing: 'sequential' as const, choose: policyAdaptiveSequential, speedUse: 'none' as const },
  { name: 'speed-aware adaptive', routing: 'sequential' as const, choose: policySpeedAwareAdaptive, speedUse: 'none' as const },
  { name: 'Bayesian delivery-max', routing: 'belief' as const, choose: policyBayesianUnrestricted, speedUse: 'none' as const },
  { name: 'Bayesian + on-time gate', routing: 'belief' as const, choose: policyBayesianUnrestricted, speedUse: 'router' as const },
]

process.stdout.write(
  'policy | on-time | on-time/capital | capital-hours | hours/settled | reuse | remain-cap | unused-free | in-flight | reserved | failed | refunds | bank-a share\n'
)

for (const scenario of [
  { name: 'scarce abundant', floatRegime: 'tight' as const, deliveryHours: undefined as undefined | 'varied' },
  { name: 'varied delivery', floatRegime: 'tight' as const, deliveryHours: 'varied' as const },
]) {
  process.stdout.write(`\n${scenario.name}\n`)
  for (const policy of policies) {
    const episodes = SEEDS.map((seed) =>
      runEpisode({
        seed,
        startDate: START,
        cycles: 8,
        floatRegime: scenario.floatRegime,
        deliveryHours: scenario.deliveryHours,
        paired: true,
        routing: policy.routing,
        speedUse: policy.speedUse,
        choose: policy.choose,
      })
    )
    report(policy.name, episodes)
  }
}
