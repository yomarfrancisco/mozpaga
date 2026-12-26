import { runEpisode, type EpisodeResult } from './corridorSim'
import { policy0, policyA, policyB, policyC } from '../control/policies'
import { createWeights } from '../control/sac'

export type PolicyScore = {
  policy: string
  settledPerCapital: number[]
  failedAttempts: number[]
  refunds: number[]
}

function score(name: string, episodes: EpisodeResult[]): PolicyScore {
  return {
    policy: name,
    settledPerCapital: episodes.map((episode) => episode.settledOnTime / Math.max(1, episode.committedCapital)),
    failedAttempts: episodes.map((episode) => episode.failedAttempts),
    refunds: episodes.map((episode) => episode.refunds),
  }
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

function sd(values: number[]): number {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length))
}

export function evaluatePolicies(seeds: number[], startDate = '2026-12-01', cycles = 8): PolicyScore[] {
  const weights = createWeights(3, 'sac-untrained')
  const runners = {
    '0': policy0,
    A: policyA,
    B: policyB,
    C: policyC(weights, Math.random),
  }
  return (Object.keys(runners) as Array<keyof typeof runners>).map((name) => {
    const episodes = seeds.map((seed) =>
      runEpisode({
        seed,
        startDate,
        cycles,
        choose: runners[name],
      })
    )
    return score(name, episodes)
  })
}

export function formatScores(scores: PolicyScore[]): string {
  return scores
    .map((row) => {
      return `${row.policy}: settled/capital ${mean(row.settledPerCapital).toFixed(3)} ± ${sd(row.settledPerCapital).toFixed(3)}; failed ${mean(row.failedAttempts).toFixed(2)}; refunds ${mean(row.refunds).toFixed(2)}`
    })
    .join('\n')
}

if (require.main === module) {
  const scores = evaluatePolicies([1, 2, 3, 4, 5])
  process.stdout.write(formatScores(scores) + '\n')
}
