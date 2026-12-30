/**
 * Held-out comparison after the free-float and conservation fixes.
 * Results are simulated, not live.
 */
import { runEpisode, type EpisodeResult } from './corridorSim'
import { policyA, policyB, policyC } from '../control/policies'
import { LIVE_SAC_WEIGHTS } from '../control/sacLiveWeights'
import type { SacWeights } from '../control/sac'

export type CorrectedScore = {
  label: 'simulated'
  name: string
  cases: number
  settledOnTime: number
  settledCi95: number
  conservedCycles: number
  cycles: number
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

function sd(values: number[]): number {
  if (values.length < 2) return 0
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1))
}

function score(name: string, episodes: EpisodeResult[]): CorrectedScore {
  const settled = episodes.map((episode) => episode.settledOnTime)
  const cycles = episodes.reduce((sum, episode) => sum + episode.cycles.length, 0)
  const conservedCycles = episodes.reduce(
    (sum, episode) => sum + episode.cycles.filter((cycle) => cycle.conserved).length,
    0
  )
  return {
    label: 'simulated',
    name,
    cases: episodes.length,
    settledOnTime: mean(settled),
    settledCi95: 1.96 * sd(settled) / Math.sqrt(Math.max(1, settled.length)),
    conservedCycles,
    cycles,
  }
}

export function unseenSeeds(count = 200, start = 1000): number[] {
  return Array.from({ length: count }, (_, index) => start + index)
}

export function compareCorrectedPolicies(
  seeds = unseenSeeds(200),
  startDate = '2026-12-13',
  cycles = 6,
  retrained?: SacWeights
): CorrectedScore[] {
  const run = (choose: Parameters<typeof runEpisode>[0]['choose']) =>
    seeds.map((seed) => runEpisode({ seed, startDate, cycles, choose }))
  const rows = [
    score('policy A', run(policyA)),
    score('policy B', run(policyB)),
    score('live controller', run(policyC(LIVE_SAC_WEIGHTS, () => 0.3))),
  ]
  if (retrained) rows.push(score('retrained controller', run(policyC(retrained, () => 0.3))))
  return rows
}

if (require.main === module) {
  process.stdout.write(JSON.stringify({ label: 'simulated', scores: compareCorrectedPolicies() }, null, 2) + '\n')
}
