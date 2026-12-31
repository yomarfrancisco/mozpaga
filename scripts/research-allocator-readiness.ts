/**
 * Production-readiness experiments for the remainder-split allocator.
 * Live routing is not changed. Untouched evaluation seeds are not used.
 *
 *   pnpm exec tsx scripts/research-allocator-readiness.ts
 */
import {
  runEpisode,
  type ClockMode,
  type EpisodeResult,
  type SimPath,
} from '../functions/src/engine/simulator/corridorSim'
import {
  policyB,
  policyBayesianUnrestricted,
  policyC,
  policyMpc,
} from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import { runLiveDeskEngine } from '../functions/src/engine/liveEngine'
import { buildRouteEvidence } from '../functions/src/engine/belief/evidence'
import type { NewRouteEvidenceInput, RouteEvidence } from '../functions/src/engine/belief/types'

const SEEDS = Array.from({ length: 200 }, (_, index) => 1000 + index)
const FINE_SEEDS = Array.from({ length: 40 }, (_, index) => 1000 + index)
const START = '2026-12-13'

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
function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function conflictBanks(): SimPath[] {
  return [
    { id: 'bank-a', groupId: 'bank-a', accountId: 'zar', capGroup: null, mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24], typicalHours: 16, typicalCustomerHours: 6, spreadHours: 1.5 },
    { id: 'bank-b', groupId: 'bank-b', accountId: 'zar', capGroup: 'bank-b', mu: Math.log(70), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22], typicalHours: 6, typicalCustomerHours: 16, spreadHours: 3 },
    { id: 'rail', groupId: 'rail', accountId: 'zar', capGroup: null, mu: Math.log(55), rho: 0.8, sigma: 0.07, zeta: [0, -0.03, -0.08], typicalHours: 10, typicalCustomerHours: 10, spreadHours: 2.5 },
  ]
}

function permuteBankAAndRail(paths: SimPath[]): SimPath[] {
  const a = paths.find((path) => path.id === 'bank-a')!
  const rail = paths.find((path) => path.id === 'rail')!
  return paths.map((path) => {
    if (path.id === 'bank-a') {
      return { ...path, mu: rail.mu, rho: rail.rho, sigma: rail.sigma, zeta: rail.zeta, typicalHours: rail.typicalHours, typicalCustomerHours: rail.typicalCustomerHours, spreadHours: rail.spreadHours }
    }
    if (path.id === 'rail') {
      return { ...path, mu: a.mu, rho: a.rho, sigma: a.sigma, zeta: a.zeta, typicalHours: a.typicalHours, typicalCustomerHours: a.typicalCustomerHours, spreadHours: a.spreadHours }
    }
    return path
  })
}

type Policy = {
  name: string
  choose: (view: Parameters<typeof policyB>[0]) => ReturnType<typeof policyB>
}

const policies: Policy[] = [
  { name: 'heuristic B', choose: policyB },
  { name: 'Bayesian', choose: policyBayesianUnrestricted },
  { name: 'MPC', choose: policyMpc },
  { name: 'SAC', choose: policyC(LIVE_SAC_WEIGHTS, () => 0.3) },
]

function share(episodes: EpisodeResult[], pathId: string): number {
  return mean(
    episodes.map((episode) => {
      const total = Object.values(episode.amountByPath).reduce((sum, value) => sum + value, 0)
      return total > 0 ? (episode.amountByPath[pathId] || 0) / total : 0
    })
  )
}

function runPolicy(
  policy: Policy,
  seed: number,
  extra: {
    paths?: SimPath[]
    residualMode?: 'last' | 'symmetric' | 'split'
    routerGrid?: number
    forceRegime?: number
    recoveryAware?: boolean
  }
): EpisodeResult {
  const input = {
    seed,
    startDate: START,
    cycles: 8,
    floatRegime: 'tight' as const,
    paired: true,
    routing: 'belief' as const,
    clockMode: 'independent' as ClockMode,
    enforcePathBudgets: true,
    choose: policy.choose,
    ...extra,
  }
  try {
    return runEpisode(input)
  } catch (error) {
    process.stderr.write(`retry seed=${seed} ${policy.name} ${String(error)}\n`)
    return runEpisode(input)
  }
}

function printMatrix(
  title: string,
  rows: Array<{ name: string; episodes: EpisodeResult[] }>
) {
  write(`\n${title}`)
  write('policy | on-time | vs SAC | customer h | recovery h | capital-hours | failed | bank-a | bank-b | rail')
  const sac = rows.find((row) => row.name.startsWith('SAC'))
  for (const row of rows) {
    const onTime = row.episodes.map((episode) => episode.settledOnTime)
    const vs = sac
      ? row.episodes.map((episode, index) => episode.settledOnTime - sac.episodes[index]!.settledOnTime)
      : onTime.map(() => 0)
    const sent = row.episodes.map((episode) => Object.values(episode.amountByPath).reduce((sum, value) => sum + value, 0))
    const customer = mean(row.episodes.map((episode, index) => (sent[index]! > 0 ? episode.customerHours / sent[index]! : 0)))
    const recovery = mean(row.episodes.map((episode, index) => (sent[index]! > 0 ? episode.recoveryHours / sent[index]! : 0)))
    write(
      `${row.name} | ${interval(onTime)} | ${interval(vs)} | ${customer.toFixed(2)} | ${recovery.toFixed(2)} | ${mean(row.episodes.map((episode) => episode.capitalHours)).toFixed(1)} | ${mean(row.episodes.map((episode) => episode.failedAttempts)).toFixed(2)} | ${share(row.episodes, 'bank-a').toFixed(3)} | ${share(row.episodes, 'bank-b').toFixed(3)} | ${share(row.episodes, 'rail').toFixed(3)}`
    )
  }
}

write('Latest prior matrix used last-path remainder for SAC, MPC, heuristic B and last-grid Bayes; only Bayesian corrected used symmetric remainder.')
write('Corrected matrices below enforce path budgets as allocator caps, matching live routing. Historical last-grid numbers without those caps are reproduced first.')

for (const mode of ['last', 'symmetric', 'split'] as const) {
  const conflict = policies.map((policy) => {
    process.stderr.write(`conflict ${mode} | ${policy.name}\n`)
    return { name: policy.name, episodes: SEEDS.map((seed) => runPolicy(policy, seed, { paths: conflictBanks(), residualMode: mode })) }
  })
  printMatrix(`Path conflict, allocator ${mode}, seeds 1000-1199`, conflict)

  const squeeze = policies.map((policy) => {
    process.stderr.write(`squeeze ${mode} | ${policy.name}\n`)
    return { name: policy.name, episodes: SEEDS.map((seed) => runPolicy(policy, seed, { residualMode: mode, forceRegime: 2 })) }
  })
  printMatrix(`Forced squeeze, allocator ${mode}, seeds 1000-1199`, squeeze)
}

{
  const fine = policies.map((policy) => {
    process.stderr.write(`conflict fine | ${policy.name}\n`)
    return {
      name: policy.name,
      episodes: FINE_SEEDS.map((seed) => runPolicy(policy, seed, { paths: conflictBanks(), residualMode: 'split', routerGrid: 1 })),
    }
  })
  printMatrix('Path conflict, split allocator, fine grid 1, seeds 1000-1039', fine)
}

{
  const permuted = permuteBankAAndRail(conflictBanks())
  for (const mode of ['last', 'split'] as const) {
    const rows = policies.map((policy) => {
      process.stderr.write(`permute ${mode} | ${policy.name}\n`)
      return { name: policy.name, episodes: SEEDS.map((seed) => runPolicy(policy, seed, { paths: permuted, residualMode: mode })) }
    })
    printMatrix(`Path conflict with bank-a and rail economics swapped, allocator ${mode}`, rows)
  }
}

{
  write('\nRecovery-aware experimental comparison under split allocator, path conflict')
  const base = SEEDS.map((seed) => runPolicy(policies[1]!, seed, { paths: conflictBanks(), residualMode: 'split' }))
  const recovery = SEEDS.map((seed) =>
    runPolicy(policies[1]!, seed, { paths: conflictBanks(), residualMode: 'split', recoveryAware: true })
  )
  const mpc = SEEDS.map((seed) => runPolicy(policies[2]!, seed, { paths: conflictBanks(), residualMode: 'split' }))
  write(`Bayes split ${interval(base.map((episode) => episode.settledOnTime))} recovery-h ${mean(base.map((episode) => episode.recoveryHours / Math.max(1, Object.values(episode.amountByPath).reduce((s, v) => s + v, 0)))).toFixed(2)} capital-h ${mean(base.map((episode) => episode.capitalHours)).toFixed(1)}`)
  write(`Bayes split+recovery ${interval(recovery.map((episode) => episode.settledOnTime))} recovery-h ${mean(recovery.map((episode) => episode.recoveryHours / Math.max(1, Object.values(episode.amountByPath).reduce((s, v) => s + v, 0)))).toFixed(2)} capital-h ${mean(recovery.map((episode) => episode.capitalHours)).toFixed(1)}`)
  write(`MPC split ${interval(mpc.map((episode) => episode.settledOnTime))} recovery-h ${mean(mpc.map((episode) => episode.recoveryHours / Math.max(1, Object.values(episode.amountByPath).reduce((s, v) => s + v, 0)))).toFixed(2)} capital-h ${mean(mpc.map((episode) => episode.capitalHours)).toFixed(1)}`)
}

function evidenceRow(partial: Partial<NewRouteEvidenceInput> & Pick<NewRouteEvidenceInput, 'kind' | 'eventAt'>): RouteEvidence {
  return buildRouteEvidence({
    source: 'simulation',
    provenance: 'simulation',
    trustClass: 'simulation',
    attemptEligibility: 'eligible_submitted',
    causeClass: 'unknown',
    merchantPrincipalId: 'merchant-a',
    invoiceIssuerEntityId: 'merchant-a',
    mozambiqueBuyerId: 'buyer-a',
    cardId: '1',
    cardIssuerBankId: 'fnb',
    posTerminalId: '1',
    acquirerBankId: 'fnb',
    invoiceId: 'inv-a',
    economicPaymentId: partial.economicPaymentId || 'pay-a',
    testRunId: 'shadow-alloc-1',
    cycleNumber: 1,
    requestedZar: 8000,
    settledZar: null,
    settledAt: null,
    ingestedAt: partial.ingestedAt || partial.eventAt,
    linkedObservationId: null,
    operatorUid: null,
    evidenceRef: null,
    notes: [],
    ...partial,
  })
}

write('\nProduction shadow comparison on synthetic live-engine inputs. No live decisions were changed.')
write('Historical eligible live inputs were not available in this checkout.')
const shadowCases = [
  {
    name: 'live-test 20000 / 4 pairs',
    obligation: 20_000,
    availableCapital: 25_000,
    legalPairs: [
      { cardId: 1, machineId: 1 },
      { cardId: 2, machineId: 2 },
      { cardId: 3, machineId: 3 },
      { cardId: 4, machineId: 4 },
    ],
  },
  {
    name: 'non-multiple 22000 / 8 pairs',
    obligation: 22_000,
    availableCapital: 30_000,
    legalPairs: Array.from({ length: 8 }, (_, index) => ({ cardId: index + 1, machineId: (index % 4) + 1 })),
  },
  {
    name: 'tight capital 15000 / 8 pairs',
    obligation: 18_000,
    availableCapital: 15_000,
    legalPairs: Array.from({ length: 8 }, (_, index) => ({ cardId: index + 1, machineId: (index % 4) + 1 })),
  },
]
const evidence = [
  evidenceRow({ kind: 'authorised', eventAt: '2026-12-01T10:00:00.000Z' }),
  evidenceRow({ kind: 'zar_available', eventAt: '2026-12-01T16:00:00.000Z', settledZar: 8000 }),
]
for (const row of shadowCases) {
  const input = {
    obligation: row.obligation,
    availableCapital: row.availableCapital,
    legalPairs: row.legalPairs,
    evidence,
    nowIso: '2026-12-02T09:00:00.000Z',
    rng: () => 0.3,
  }
  const t0 = Date.now()
  const current = runLiveDeskEngine(input)
  const currentMs = Date.now() - t0
  const t1 = Date.now()
  const corrected = runLiveDeskEngine({ ...input, residualMode: 'split' })
  const splitMs = Date.now() - t1
  const ids = new Set([...current.amounts.map((item) => item.pathId), ...corrected.amounts.map((item) => item.pathId)])
  const changed = [...ids].filter((pathId) => {
    const a = current.amounts.find((item) => item.pathId === pathId)?.amount || 0
    const b = corrected.amounts.find((item) => item.pathId === pathId)?.amount || 0
    return Math.abs(a - b) > 1e-6
  })
  write(
    `${row.name} | current ${current.amounts.map((item) => `${item.pathId}:${item.amount}`).join('+') || 'none'} p=${current.deliveryProbability.toFixed(4)} gap=${current.optimalityGap.toFixed(4)} ${currentMs}ms | split ${corrected.amounts.map((item) => `${item.pathId}:${item.amount}`).join('+') || 'none'} p=${corrected.deliveryProbability.toFixed(4)} gap=${corrected.optimalityGap.toFixed(4)} ${splitMs}ms | changed=${changed.length} residual current=${(row.obligation - current.deployedAmount).toFixed(2)} split=${(row.obligation - corrected.deployedAmount).toFixed(2)}`
  )
}
