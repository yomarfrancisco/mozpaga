/**
 * Simulated comparison of speed-aware policies.
 * Results are simulated, not live.
 */
import { runEpisode, type EpisodeResult, type FloatRegime, type SpeedUse } from './corridorSim'
import { policyC, simpleSpeedRule } from '../control/policies'
import { LIVE_SAC_WEIGHTS } from '../control/sacLiveWeights'

export type SimulatedScore = {
  label: 'simulated'
  name: string
  floatRegime: FloatRegime
  cases: number
  valuePerFloatPerDay: number
  valueCi95: number
  onTimeShare: number
  onTimeCi95: number
  floatRanOutDays: number
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

function sd(values: number[]): number {
  if (values.length < 2) return 0
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1))
}

function ci95(values: number[]): number {
  return 1.96 * sd(values) / Math.sqrt(Math.max(1, values.length))
}

function score(name: string, floatRegime: FloatRegime, episodes: EpisodeResult[]): SimulatedScore {
  const values = episodes.map((episode) => episode.valuePerFloatPerDay)
  const onTime = episodes.map((episode) => episode.onTimeShare)
  return {
    label: 'simulated',
    name,
    floatRegime,
    cases: episodes.length,
    valuePerFloatPerDay: mean(values),
    valueCi95: ci95(values),
    onTimeShare: mean(onTime),
    onTimeCi95: ci95(onTime),
    floatRanOutDays: mean(episodes.map((episode) => episode.floatRanOutDays)),
  }
}

const POLICIES: Array<{ name: string; speedUse: SpeedUse; simple?: boolean }> = [
  { name: 'current engine', speedUse: 'none' },
  { name: 'speed in the router only', speedUse: 'router' },
  { name: 'speed in the controller only', speedUse: 'controller' },
  { name: 'speed in both', speedUse: 'both' },
  { name: 'simple rule', speedUse: 'both', simple: true },
  { name: 'true speeds', speedUse: 'oracle' },
]

export function unseenSeeds(count = 200, start = 1000): number[] {
  return Array.from({ length: count }, (_, index) => start + index)
}

export function compareSpeedPolicies(
  seeds = unseenSeeds(200),
  startDate = '2026-12-13',
  cycles = 6
): SimulatedScore[] {
  const regimes: FloatRegime[] = ['plenty', 'tight']
  const scores: SimulatedScore[] = []
  for (const floatRegime of regimes) {
    for (const policy of POLICIES) {
      const episodes = seeds.map((seed) =>
        runEpisode({
          seed,
          startDate,
          cycles,
          floatRegime,
          speedUse: policy.speedUse,
          choose: policy.simple ? simpleSpeedRule : policyC(LIVE_SAC_WEIGHTS, () => 0.3),
        })
      )
      scores.push(score(policy.name, floatRegime, episodes))
    }
  }
  return scores
}

if (require.main === module) {
  process.stdout.write(JSON.stringify({ label: 'simulated', scores: compareSpeedPolicies() }, null, 2) + '\n')
}
