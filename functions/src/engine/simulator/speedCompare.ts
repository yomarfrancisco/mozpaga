/**
 * Simulated comparison of the current engine, the shadow speed controller,
 * and a simple rule. Results are simulated, not live.
 */
import { runEpisode, type EpisodeResult } from './corridorSim'
import { policyC, simpleSpeedRule } from '../control/policies'
import { LIVE_SAC_WEIGHTS } from '../control/sacLiveWeights'
import { SPEED_SAC_WEIGHTS } from '../control/sacSpeedWeights'

export type SimulatedScore = {
  label: 'simulated'
  name: string
  valuePerFloatPerDay: number
  onTimeShare: number
  floatRanOutDays: number
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

function score(name: string, episodes: EpisodeResult[]): SimulatedScore {
  return {
    label: 'simulated',
    name,
    valuePerFloatPerDay: mean(episodes.map((episode) => episode.valuePerFloatPerDay)),
    onTimeShare: mean(episodes.map((episode) => episode.onTimeShare)),
    floatRanOutDays: mean(episodes.map((episode) => episode.floatRanOutDays)),
  }
}

export function compareSpeedPolicies(seeds = [11, 12, 13, 14, 15, 16], startDate = '2026-12-01', cycles = 8): SimulatedScore[] {
  const current = seeds.map((seed) =>
    runEpisode({
      seed,
      startDate,
      cycles,
      deliveryHours: 'varied',
      choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3),
    })
  )
  const next = seeds.map((seed) =>
    runEpisode({
      seed,
      startDate,
      cycles,
      deliveryHours: 'varied',
      choose: policyC(SPEED_SAC_WEIGHTS, () => 0.3),
    })
  )
  const simple = seeds.map((seed) =>
    runEpisode({
      seed,
      startDate,
      cycles,
      deliveryHours: 'varied',
      choose: simpleSpeedRule,
    })
  )
  return [
    score('current engine', current),
    score('shadow speed engine', next),
    score('simple rule', simple),
  ]
}

if (require.main === module) {
  process.stdout.write(JSON.stringify({ label: 'simulated', scores: compareSpeedPolicies() }, null, 2) + '\n')
}
