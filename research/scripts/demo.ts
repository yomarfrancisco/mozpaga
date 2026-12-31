/**
 * Short research demonstration. Development seeds only.
 *
 *   pnpm research:demo
 */
import { runWithinBankEpisode } from '../../functions/src/engine/simulator/withinBankEpisode'
import { DEVELOPMENT_SEEDS } from '../../functions/src/engine/simulator/withinBankWorld'

const seeds = DEVELOPMENT_SEEDS.slice(0, 2)

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

const bank = seeds.map((seed) =>
  runWithinBankEpisode({ seed, condition: 'strong-heterogeneity', mode: 'bank', admission: 'accept-all', allocator: 'recovery-aware' })
)
const path = seeds.map((seed) =>
  runWithinBankEpisode({ seed, condition: 'strong-heterogeneity', mode: 'path', admission: 'accept-all', allocator: 'recovery-aware' })
)
const reliable = seeds.map((seed) =>
  runWithinBankEpisode({
    seed,
    condition: 'strong-heterogeneity',
    mode: 'path',
    admission: 'exposure-cap',
    allocator: 'customer-first',
    exposureCap: 26,
    openingZar: 30,
  })
)

process.stdout.write(
  [
    'PAGA research demonstration. Development seeds 1000-1001. Evaluation seeds stay closed.',
    `strong heterogeneity, recovery-aware, bank learning on-time ${mean(bank.map((row) => row.onTime)).toFixed(2)}`,
    `strong heterogeneity, recovery-aware, path learning on-time ${mean(path.map((row) => row.onTime)).toFixed(2)}`,
    `strong heterogeneity, exposure cap 26, customer-first on-time ${mean(reliable.map((row) => row.onTime)).toFixed(2)} aggregate amount reliability ${
      reliable.reduce((sum, row) => sum + row.onTime, 0) / Math.max(1, reliable.reduce((sum, row) => sum + row.accepted, 0))
    }`,
    'These two-seed figures are a smoke check. Published tables use the full development seed ranges.',
    '',
  ].join('\n')
)
