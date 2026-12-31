/**
 * Phase 1 identification repairs for Two Clocks, One Float.
 * Development seeds only. Version 3 paper outputs are not rewritten.
 *
 *   pnpm research:phase1
 *   pnpm research:phase1 --smoke
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEVELOPMENT_SEEDS, type ClockScheduleName, type WithinBankCondition } from '../../functions/src/engine/simulator/withinBankWorld'
import { runWithinBankEpisode, type AllocatorRule } from '../../functions/src/engine/simulator/withinBankEpisode'
import type { InfoMode } from '../../functions/src/engine/simulator/withinBankLearn'
import { mean, pairedBootstrapInterval, pairedTInterval, sd } from '../../functions/src/engine/simulator/researchStats'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(root, 'research', 'results', 'phase1')
mkdirSync(outDir, { recursive: true })

const smoke = process.argv.includes('--smoke')
const SEEDS = smoke ? DEVELOPMENT_SEEDS.slice(0, 2) : DEVELOPMENT_SEEDS
const STREAMS = smoke ? 1 : 24
const FOUR = ['a1', 'a2', 'b1', 'b2']

type Policy = { key: string; info: InfoMode; rank: AllocatorRule }
const POLICIES: Policy[] = [
  { key: 'BC', info: 'bank', rank: 'customer-first' },
  { key: 'PC', info: 'path', rank: 'customer-first' },
  { key: 'BR', info: 'bank', rank: 'recovery-aware' },
  { key: 'PR', info: 'path', rank: 'recovery-aware' },
  { key: 'HC', info: 'hierarchical', rank: 'customer-first' },
  { key: 'HR', info: 'hierarchical', rank: 'recovery-aware' },
  { key: 'OBC', info: 'oracle-bank-mean', rank: 'customer-first' },
  { key: 'OPC', info: 'oracle-path-mean', rank: 'customer-first' },
  { key: 'OBR', info: 'oracle-bank-mean', rank: 'recovery-aware' },
  { key: 'OPR', info: 'oracle-path-mean', rank: 'recovery-aware' },
]

function permutations(ids: string[]): string[][] {
  if (ids.length <= 1) return [ids]
  const out: string[][] = []
  for (let i = 0; i < ids.length; i++) {
    const rest = ids.filter((_, index) => index !== i)
    for (const perm of permutations(rest)) out.push([ids[i]!, ...perm])
  }
  return out
}

const fourOrders = smoke ? [FOUR, ['b2', 'b1', 'a2', 'a1']] : permutations(FOUR)

function runEpisode(input: {
  seed: number
  info: InfoMode
  rank: AllocatorRule
  condition?: WithinBankCondition
  clockSchedule?: ClockScheduleName
  order?: string[]
  tieBreak: 'priority' | 'decision-random'
  tieSeed: number
}) {
  return runWithinBankEpisode({
    seed: input.seed,
    condition: input.condition ?? 'strong-heterogeneity',
    mode: input.info,
    allocator: input.rank,
    explore: false,
    spec: 'manuscript-v2-ledger',
    capacityEstimator: 'shared',
    openingZar: 30,
    admission: 'accept-all',
    clockSchedule: input.clockSchedule,
    tieBreak: input.tieBreak,
    priorityOrder: input.order,
    tieSeed: input.tieSeed,
  })
}

function interval(values: number[]) {
  return { t: pairedTInterval(values), boot: pairedBootstrapInterval(values), sd: sd(values) }
}

function summarisePolicyMeans(rows: Array<Record<string, number>>) {
  const keys = POLICIES.map((policy) => policy.key)
  const means = Object.fromEntries(keys.map((key) => [key, mean(rows.map((row) => row[key]!))]))
  const C = rows.map((row) => row.PC! - row.BC!)
  const R = rows.map((row) => row.PR! - row.BR!)
  const I = rows.map((row) => row.PR! - row.BR! - (row.PC! - row.BC!))
  const poolingR = rows.map((row) => row.HR! - row.PR!)
  const oracleInfoR = rows.map((row) => row.OPR! - row.OBR!)
  const pathLearnCostR = rows.map((row) => row.OPR! - row.PR!)
  const bankLearnCostR = rows.map((row) => row.OBR! - row.BR!)
  return {
    means,
    C: interval(C),
    R: interval(R),
    I: interval(I),
    poolingMinusPathRecovery: interval(poolingR),
    pathOracleMinusBankOracleRecovery: interval(oracleInfoR),
    pathOracleMinusPathLearnerRecovery: interval(pathLearnCostR),
    bankOracleMinusBankLearnerRecovery: interval(bankLearnCostR),
    seedI: I,
  }
}

function collectDecisionRandom(input: { condition?: WithinBankCondition; clockSchedule?: ClockScheduleName }) {
  const bySeed = SEEDS.map((seed) => {
    const row: Record<string, number> = { seed }
    for (const policy of POLICIES) row[policy.key] = 0
    return row
  })
  for (let stream = 0; stream < STREAMS; stream++) {
    for (let index = 0; index < SEEDS.length; index++) {
      const seed = SEEDS[index]!
      for (const policy of POLICIES) {
        const episode = runEpisode({
          seed,
          info: policy.info,
          rank: policy.rank,
          condition: input.condition,
          clockSchedule: input.clockSchedule,
          tieBreak: 'decision-random',
          tieSeed: seed + 17000 + stream * 97,
        })
        bySeed[index]![policy.key]! += episode.onTime / STREAMS
      }
    }
  }
  return { seeds: bySeed, summary: summarisePolicyMeans(bySeed) }
}

function collectOrderSpread(input: { condition?: WithinBankCondition; clockSchedule?: ClockScheduleName }) {
  const orderRows: Array<Record<string, string | number>> = []
  for (const order of fourOrders) {
    const totals: Record<string, number> = { BC: 0, PC: 0, BR: 0, PR: 0 }
    for (const seed of SEEDS) {
      for (const policy of POLICIES.filter((row) => ['BC', 'PC', 'BR', 'PR'].includes(row.key))) {
        const episode = runEpisode({
          seed,
          info: policy.info,
          rank: policy.rank,
          condition: input.condition,
          clockSchedule: input.clockSchedule,
          order,
          tieBreak: 'priority',
          tieSeed: seed + 17000,
        })
        totals[policy.key]! += episode.onTime / SEEDS.length
      }
    }
    const I = totals.PR! - totals.BR! - (totals.PC! - totals.BC!)
    orderRows.push({ order: order.join(''), ...totals, I })
  }
  const interactions = orderRows.map((row) => Number(row.I))
  return {
    orders: orderRows,
    min: Math.min(...interactions),
    max: Math.max(...interactions),
    positive: interactions.filter((value) => value > 0).length,
    n: interactions.length,
    mean: mean(interactions),
  }
}

const started = Date.now()
const aligned = collectDecisionRandom({ clockSchedule: 'aligned' })
const opposing = collectDecisionRandom({ clockSchedule: 'opposing' })
const strong = collectDecisionRandom({ condition: 'strong-heterogeneity' })
const headline = opposing.summary.seedI.map((value, index) => value - aligned.summary.seedI[index]!)
const orderAligned = collectOrderSpread({ clockSchedule: 'aligned' })
const orderOpposing = collectOrderSpread({ clockSchedule: 'opposing' })
const orderHeadline = orderOpposing.orders.map((row, index) => Number(row.I) - Number(orderAligned.orders[index]!.I))

const report = {
  smoke,
  seeds: `${SEEDS[0]}-${SEEDS[SEEDS.length - 1]}`,
  evaluationSeedsClosed: true,
  specification: 'manuscript-v2-ledger',
  capacityEstimator: 'shared',
  defaultTieBreak: 'decision-random',
  streams: STREAMS,
  note: 'Version 3 paper outputs are unchanged. This run repairs capacity, ties, oracles and pooling on development seeds only.',
  aligned: aligned.summary,
  opposing: opposing.summary,
  strong: strong.summary,
  opposingMinusAligned: interval(headline),
  orderSpread: {
    aligned: orderAligned,
    opposing: orderOpposing,
    opposingMinusAligned: {
      min: Math.min(...orderHeadline),
      max: Math.max(...orderHeadline),
      positive: orderHeadline.filter((value) => value > 0).length,
      n: orderHeadline.length,
      mean: mean(orderHeadline),
      values: orderHeadline,
    },
  },
  elapsedSec: (Date.now() - started) / 1000,
}

writeFileSync(join(outDir, smoke ? 'smoke.json' : 'headlines.json'), JSON.stringify(report, null, 2))
writeFileSync(
  join(outDir, smoke ? 'smoke-orders.json' : 'orders.json'),
  JSON.stringify({ aligned: orderAligned.orders, opposing: orderOpposing.orders }, null, 2)
)
console.log(
  JSON.stringify(
    {
      smoke,
      opposingMinusAligned: report.opposingMinusAligned.t,
      orderPositive: report.orderSpread.opposingMinusAligned.positive,
      orderN: report.orderSpread.opposingMinusAligned.n,
      poolingMinusPathRecovery: strong.summary.poolingMinusPathRecovery.t,
      pathOracleMinusBankOracleRecovery: opposing.summary.pathOracleMinusBankOracleRecovery.t,
      elapsedSec: report.elapsedSec,
    },
    null,
    2
  )
)
