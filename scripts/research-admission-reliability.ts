/**
 * Commitment-safe admission across policies, thresholds, and robustness.
 * Final evaluation dates stay unused. Seeds 1000-1039 remain the experimental set.
 *
 *   pnpm exec tsx scripts/research-admission-reliability.ts
 */
import {
  policyAdaptiveSequential,
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
  policySpeedAwareAdaptive,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import { runValidatedEpisode, type DeadlineMode } from '../functions/src/engine/simulator/validatedDemand'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const UNSEEN = Array.from({ length: 20 }, (_, index) => 2000 + index)
const THRESHOLDS = [0.75, 0.9, 1, 1.1, 1.25]
const DEADLINE: DeadlineMode = 'rolling-18-instruct'

const policies = [
  { name: 'adaptive capacity sequential', choose: policyAdaptiveSequential },
  { name: 'speed-aware sequential', choose: policySpeedAwareAdaptive },
  { name: 'heuristic B', choose: policyB },
  { name: 'Bayesian', choose: policyBayesianUnrestricted },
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

function runPolicy(
  policy: (typeof policies)[number],
  seeds: number[],
  extra: Partial<Parameters<typeof runValidatedEpisode>[0]> = {}
) {
  return seeds.map((seed) =>
    runValidatedEpisode({
      seed,
      mode: 'arriving',
      condition: 'path-conflict',
      admission: 'commitment-safe',
      choose: policy.choose,
      recoveryAware: policy.recoveryAware,
      deadlineMode: DEADLINE,
      ...extra,
    })
  )
}

write('Admission reliability. Path-conflict. Rolling 18h from bank instruction. Seeds 1000-1039.')
write('policy | accepted | refused | on-time | amount rel | count rel | late count | breach count | on-time amount')

const baseline = new Map<string, ReturnType<typeof runValidatedEpisode>[]>()
for (const policy of policies) {
  process.stderr.write(`admission | ${policy.name}\n`)
  const rows = runPolicy(policy, SEEDS)
  baseline.set(policy.name, rows)
  write(
    [
      policy.name,
      interval(rows.map((row) => row.accepted)),
      interval(rows.map((row) => row.refused)),
      interval(rows.map((row) => row.onTime)),
      interval(rows.map((row) => row.amountReliability)),
      interval(rows.map((row) => row.countReliability)),
      interval(rows.map((row) => row.lateCount)),
      interval(rows.map((row) => row.breachCount)),
      interval(rows.map((row) => row.onTime)),
    ].join(' | ')
  )
}

write('\nPaired on-time amount versus speed-aware sequential')
const speed = baseline.get('speed-aware sequential')!
for (const policy of policies) {
  if (policy.name === 'speed-aware sequential') continue
  const rows = baseline.get(policy.name)!
  const diffs = rows.map((row, index) => row.onTime - speed[index]!.onTime)
  const rel = rows.map((row, index) => row.amountReliability - speed[index]!.amountReliability)
  write(`${policy.name} | on-time ${interval(diffs)} | amount-rel ${interval(rel)}`)
}

write('\nAdmission threshold sweep. Scale multiplies believed customer hours.')
write('policy | scale | accepted | amount rel | count rel | on-time | breach count')
for (const name of ['speed-aware sequential', 'SAC', 'MPC', 'heuristic B'] as const) {
  const policy = policies.find((row) => row.name === name)!
  for (const scale of THRESHOLDS) {
    process.stderr.write(`threshold | ${name} | ${scale}\n`)
    const rows = runPolicy(policy, SEEDS, { admissionScale: scale })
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

write('\nRobustness. SAC and speed-aware. Frozen SAC sees named slots only.')
write('case | policy | accepted | on-time | amount rel | count rel')
const robustness: Array<{ name: string; extra: Partial<Parameters<typeof runValidatedEpisode>[0]>; seeds?: number[] }> = [
  { name: 'cold-start', extra: {} },
  { name: 'warm-start-4', extra: { warmupCycles: 4 } },
  { name: 'long-history-24', extra: { cycles: 24 } },
  { name: 'shuffled-economics', extra: { shuffleEconomics: true } },
  { name: 'leadership-shift-4', extra: { leadershipShiftAt: 4 } },
  { name: 'unseen-conflict', extra: { condition: 'unseen-conflict' }, seeds: UNSEEN },
]
for (const item of robustness) {
  for (const name of ['speed-aware sequential', 'SAC'] as const) {
    const policy = policies.find((row) => row.name === name)!
    process.stderr.write(`robust | ${item.name} | ${name}\n`)
    const rows = runPolicy(policy, item.seeds ?? SEEDS, item.extra)
    write(
      [
        item.name,
        name,
        interval(rows.map((row) => row.accepted)),
        interval(rows.map((row) => row.onTime)),
        interval(rows.map((row) => row.amountReliability)),
        interval(rows.map((row) => row.countReliability)),
      ].join(' | ')
    )
  }
}
