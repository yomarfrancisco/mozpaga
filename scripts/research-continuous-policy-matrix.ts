/**
 * Validated continuous-demand policy matrix.
 * Historical demand script and corridorSim stay unchanged.
 *
 *   pnpm exec tsx scripts/research-continuous-policy-matrix.ts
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
import {
  runValidatedEpisode,
  type AdmissionMode,
  type BankCondition,
} from '../functions/src/engine/simulator/validatedDemand'

const SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const CONDITIONS: BankCondition[] = [
  'coincide',
  'independent',
  'customer-fast-recovery-slow',
  'customer-slow-recovery-fast',
  'path-conflict',
  'fragmented-liquidity',
]

type Policy = {
  name: string
  choose: ReturnType<typeof policyC>
  recoveryAware?: boolean
  kind: 'baseline' | 'numerical-correction' | 'new-intelligence'
}

const policies: Policy[] = [
  { name: 'adaptive capacity sequential', choose: policyAdaptiveSequential, kind: 'baseline' },
  { name: 'speed-aware sequential', choose: policySpeedAwareAdaptive, kind: 'baseline' },
  { name: 'heuristic B', choose: policyB, kind: 'baseline' },
  { name: 'Bayesian', choose: policyBayesianUnrestricted, kind: 'numerical-correction' },
  { name: 'recovery-aware Bayesian', choose: policyBayesianUnrestricted, recoveryAware: true, kind: 'new-intelligence' },
  { name: 'MPC', choose: policyMpc, kind: 'baseline' },
  { name: 'SAC', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3), kind: 'new-intelligence' },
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

function runBlock(admission: AdmissionMode, conditions: BankCondition[]) {
  write(`\nAdmission ${admission}`)
  for (const condition of conditions) {
    write(`\nCondition ${condition}`)
    write('policy | kind | presented | accepted | refused | on-time | late | failed | outstanding | on-time/presented | on-time/accepted | capital-h')
    const byPolicy: Record<string, ReturnType<typeof runValidatedEpisode>[]> = {}
    for (const policy of policies) {
      process.stderr.write(`${admission} | ${condition} | ${policy.name}\n`)
      const rows = SEEDS.map((seed) =>
        runValidatedEpisode({
          seed,
          mode: 'arriving',
          condition,
          admission,
          choose: policy.choose,
          recoveryAware: policy.recoveryAware,
          particleCount: 80,
        })
      )
      byPolicy[policy.name] = rows
      if (rows.some((row) => !row.reconOk)) write(`RECON FAIL ${policy.name}`)
      write(
        `${policy.name} | ${policy.kind} | ${interval(rows.map((row) => row.presented))} | ${interval(rows.map((row) => row.accepted))} | ${mean(rows.map((row) => row.refused)).toFixed(1)} | ${interval(rows.map((row) => row.onTime))} | ${mean(rows.map((row) => row.late)).toFixed(1)} | ${mean(rows.map((row) => row.failed)).toFixed(1)} | ${mean(rows.map((row) => row.outstanding)).toFixed(1)} | ${(mean(rows.map((row) => row.onTimePresented)) * 100).toFixed(1)}% | ${(mean(rows.map((row) => row.onTimeAccepted)) * 100).toFixed(1)}% | ${mean(rows.map((row) => row.capitalHours)).toFixed(0)}`
      )
    }
    const baselineName = 'speed-aware sequential'
    const baseline = byPolicy[baselineName]!
    write(`paired on-time/presented vs ${baselineName}`)
    for (const policy of policies) {
      if (policy.name === baselineName) continue
      const diffs = byPolicy[policy.name]!.map((row, index) => row.onTimePresented - baseline[index]!.onTimePresented)
      write(`${policy.name} | ${interval(diffs.map((value) => value * 100))}%`)
    }
  }
}

write('Validated continuous-demand matrix. Seeds 1000-1039, start 13 December 2026, hybrid allocator, drain 48h after last day.')
write('Bayesian rows use hybrid search, a numerical correction. Recovery-aware Bayesian and SAC are policy changes.')
runBlock('accept-all', CONDITIONS)
runBlock('commitment-safe', ['path-conflict', 'customer-slow-recovery-fast', 'fragmented-liquidity'])
