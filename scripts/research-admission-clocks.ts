/**
 * Admission under the three commercial environments, plus a threshold
 * sweep where the settlement clock is already running.
 *
 *   pnpm exec tsx scripts/research-admission-clocks.ts
 */
import {
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import { runValidatedEpisode, type DeadlineMode } from '../functions/src/engine/simulator/validatedDemand'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const MODES: DeadlineMode[] = ['synthetic-stress', 'rolling-18-present', 'rolling-18-instruct', 'banking-window']
const THRESHOLDS = [0.75, 0.9, 1, 1.1, 1.25]
const policies = [
  { name: 'speed-aware sequential', choose: policySpeedAwareAdaptive },
  { name: 'heuristic B', choose: policyB },
  { name: 'recovery-aware Bayesian', choose: policyBayesianUnrestricted, recoveryAware: true },
  { name: 'MPC', choose: policyMpc },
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

write('Commitment-safe admission across deadline environments. Path-conflict. Seeds 1000-1039.')
for (const mode of MODES) {
  write(`\n${mode}`)
  write('policy | accepted | refused | on-time | amount rel | count rel | breach count')
  for (const policy of policies) {
    process.stderr.write(`${mode} | ${policy.name}\n`)
    const rows = SEEDS.map((seed) =>
      runValidatedEpisode({
        seed,
        mode: 'arriving',
        condition: 'path-conflict',
        admission: 'commitment-safe',
        choose: policy.choose,
        recoveryAware: policy.recoveryAware,
        deadlineMode: mode,
      })
    )
    write(
      [
        policy.name,
        interval(rows.map((row) => row.accepted)),
        interval(rows.map((row) => row.refused)),
        interval(rows.map((row) => row.onTime)),
        interval(rows.map((row) => row.amountReliability)),
        interval(rows.map((row) => row.countReliability)),
        interval(rows.map((row) => row.breachCount)),
      ].join(' | ')
    )
  }
}

write('\nThreshold sweep on rolling-18-present, where the clock is already running')
write('policy | scale | accepted | amount rel | count rel | on-time | breach count')
for (const name of ['speed-aware sequential', 'SAC'] as const) {
  const policy = policies.find((row) => row.name === name)!
  for (const scale of THRESHOLDS) {
    process.stderr.write(`present-threshold | ${name} | ${scale}\n`)
    const rows = SEEDS.map((seed) =>
      runValidatedEpisode({
        seed,
        mode: 'arriving',
        condition: 'path-conflict',
        admission: 'commitment-safe',
        choose: policy.choose,
        deadlineMode: 'rolling-18-present',
        admissionScale: scale,
      })
    )
    write(
      [
        name,
        scale.toFixed(2),
        interval(rows.map((row) => row.accepted)),
        interval(rows.map((row) => row.amountReliability)),
        interval(rows.map((row) => row.countReliability)),
        interval(rows.map((row) => row.onTime)),
        interval(rows.map((row) => row.breachCount)),
      ].join(' | ')
    )
  }
}

write('\nCustomer-slow under commitment-safe admission')
write('mode | policy | accepted | on-time | amount rel | count rel')
for (const mode of ['synthetic-stress', 'rolling-18-instruct'] as DeadlineMode[]) {
  for (const policy of policies.filter((row) => row.name === 'speed-aware sequential' || row.name === 'SAC')) {
    process.stderr.write(`slow | ${mode} | ${policy.name}\n`)
    const rows = SEEDS.map((seed) =>
      runValidatedEpisode({
        seed,
        mode: 'arriving',
        condition: 'customer-slow-recovery-fast',
        admission: 'commitment-safe',
        choose: policy.choose,
        deadlineMode: mode,
      })
    )
    write(
      [
        mode,
        policy.name,
        interval(rows.map((row) => row.accepted)),
        interval(rows.map((row) => row.onTime)),
        interval(rows.map((row) => row.amountReliability)),
        interval(rows.map((row) => row.countReliability)),
      ].join(' | ')
    )
  }
}
