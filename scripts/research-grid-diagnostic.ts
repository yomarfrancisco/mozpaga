/**
 * Diagnostic: belief routers currently search a 5-unit grid.
 * Amounts that are not multiples of 5 can only be placed whole on the last path.
 * Grid 1 is a measurement check, not a production change.
 *
 *   pnpm exec tsx scripts/research-grid-diagnostic.ts
 */
import { runEpisode } from '../functions/src/engine/simulator/corridorSim'
import {
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'

const SEEDS = Array.from({ length: 200 }, (_, index) => 1000 + index)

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

const policies = [
  { name: 'Bayesian multipath', choose: policyBayesianUnrestricted },
  { name: 'heuristic B', choose: policyB },
  { name: 'MPC', choose: policyMpc },
  { name: 'SAC', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
]

const scenarios = [
  { name: 'scarce abundant', floatRegime: 'tight' as const, deliveryHours: undefined as undefined | 'varied' },
  { name: 'varied delivery', floatRegime: 'tight' as const, deliveryHours: 'varied' as const },
]

for (const scenario of scenarios) {
  process.stdout.write(`\n${scenario.name}\n`)
  process.stdout.write('policy | grid 5 on-time | grid 1 on-time | grid 1 bank-a share | grid 1 hours/settled\n')
  for (const policy of policies) {
    const grid5 = SEEDS.map((seed) =>
      runEpisode({
        seed,
        startDate: '2026-12-13',
        cycles: 8,
        floatRegime: scenario.floatRegime,
        deliveryHours: scenario.deliveryHours,
        paired: true,
        routing: 'belief',
        routerGrid: 5,
        choose: policy.choose,
      })
    )
    const grid1 = SEEDS.map((seed) =>
      runEpisode({
        seed,
        startDate: '2026-12-13',
        cycles: 8,
        floatRegime: scenario.floatRegime,
        deliveryHours: scenario.deliveryHours,
        paired: true,
        routing: 'belief',
        routerGrid: 1,
        choose: policy.choose,
      })
    )
    const bankA = mean(
      grid1.map((episode) => {
        const total = Object.values(episode.amountByPath).reduce((sum, value) => sum + value, 0)
        return total > 0 ? (episode.amountByPath['bank-a'] || 0) / total : 0
      })
    )
    const hours = mean(grid1.map((episode) => (episode.settledOnTime > 0 ? episode.capitalHours / episode.settledOnTime : 0)))
    process.stdout.write(
      `${policy.name} | ${interval(grid5.map((episode) => episode.settledOnTime))} | ${interval(grid1.map((episode) => episode.settledOnTime))} | ${bankA.toFixed(3)} | ${hours.toFixed(2)}\n`
    )
  }
}
