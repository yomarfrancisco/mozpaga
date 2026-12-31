/**
 * Commercial deadline environments. Historical and default validated
 * synthetic-stress runs stay unchanged.
 *
 *   pnpm exec tsx scripts/research-deadline-environments.ts
 */
import {
  policyBayesianUnrestricted,
  policyC,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import {
  runValidatedEpisode,
  type BankCondition,
  type DeadlineMode,
} from '../functions/src/engine/simulator/validatedDemand'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const MODES: DeadlineMode[] = [
  'synthetic-stress',
  'rolling-18-present',
  'rolling-18-accept',
  'rolling-18-instruct',
  'banking-window',
]
const CONDITIONS: BankCondition[] = ['path-conflict', 'customer-slow-recovery-fast']

const policies = [
  { name: 'speed-aware sequential', choose: policySpeedAwareAdaptive },
  { name: 'Bayesian', choose: policyBayesianUnrestricted },
  { name: 'SAC', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
]

function mean(values: number[]) {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}
function sd(values: number[]) {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length))
}
function interval(values: number[]) {
  const m = mean(values)
  const half = 1.96 * (sd(values) / Math.sqrt(Math.max(1, values.length)))
  return `${m.toFixed(2)} [${(m - half).toFixed(2)}, ${(m + half).toFixed(2)}]`
}
function write(line: string) {
  process.stdout.write(`${line}\n`)
}

write('Deadline environments. Seeds 1000-1039. Accept-all. Hybrid allocator.')
write('Clock start: present = invoice arrival; accept = desk acceptance; instruct = first funding / bank instruction.')

for (const mode of MODES) {
  for (const condition of CONDITIONS) {
    write(`\n${mode} | ${condition}`)
    write('policy | presented | accepted | on-time | late | on-time/presented | amount rel | count rel | breaches | present-to-instruct h')
    for (const policy of policies) {
      process.stderr.write(`${mode} | ${condition} | ${policy.name}\n`)
      const rows = SEEDS.map((seed) =>
        runValidatedEpisode({
          seed,
          mode: 'arriving',
          condition,
          admission: 'accept-all',
          choose: policy.choose,
          deadlineMode: mode,
        })
      )
      write(
        [
          policy.name,
          interval(rows.map((row) => row.presented)),
          interval(rows.map((row) => row.accepted)),
          interval(rows.map((row) => row.onTime)),
          interval(rows.map((row) => row.late)),
          interval(rows.map((row) => row.onTimePresented)),
          interval(rows.map((row) => row.amountReliability)),
          interval(rows.map((row) => row.countReliability)),
          interval(rows.map((row) => row.breachCount)),
          interval(rows.map((row) => row.meanPresentToInstruct)),
        ].join(' | ')
      )
    }
  }
}
