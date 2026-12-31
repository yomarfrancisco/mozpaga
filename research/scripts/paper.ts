/**
 * Manuscript reproduction for Two Clocks, One Float.
 *
 *   pnpm research:paper
 *   pnpm research:paper --smoke
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { DEVELOPMENT_SEEDS, worldFor, type ClockScheduleName, type WithinBankCondition } from '../../functions/src/engine/simulator/withinBankWorld'
import { runWithinBankEpisode, type AllocatorRule, type ManuscriptSpec } from '../../functions/src/engine/simulator/withinBankEpisode'
import type { DurationEstimator, InfoMode } from '../../functions/src/engine/simulator/withinBankLearn'
import {
  aggregateRatioInterval,
  episodeFailureBound,
  mean,
  pairedBootstrapInterval,
  pairedTInterval,
} from '../../functions/src/engine/simulator/researchStats'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(root, 'research', 'results', 'paper')
const figDir = join(root, 'research', 'figures', 'paper')
mkdirSync(outDir, { recursive: true })
mkdirSync(figDir, { recursive: true })

const smoke = process.argv.includes('--smoke')
const SEEDS = smoke ? DEVELOPMENT_SEEDS.slice(0, 2) : DEVELOPMENT_SEEDS
const FOUR = ['a1', 'a2', 'b1', 'b2']
const SIX = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']

type Policy = { info: InfoMode; rank: AllocatorRule }
const POLICIES: Policy[] = [
  { info: 'bank', rank: 'customer-first' },
  { info: 'path', rank: 'customer-first' },
  { info: 'bank', rank: 'recovery-aware' },
  { info: 'path', rank: 'recovery-aware' },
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

function csv(rows: Array<Record<string, string | number | boolean>>): string {
  if (!rows.length) return ''
  const keys = Object.keys(rows[0]!)
  return [keys.join(','), ...rows.map((row) => keys.map((key) => String(row[key] ?? '')).join(','))].join('\n') + '\n'
}

function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function runEpisode(input: {
  seed: number
  spec: ManuscriptSpec
  info: InfoMode
  rank: AllocatorRule
  condition?: WithinBankCondition
  clockSchedule?: ClockScheduleName
  order?: string[]
  capital?: number
  cap?: number
  estimator?: DurationEstimator
  tieBreak?: 'identifier' | 'priority' | 'episode-random' | 'decision-random'
  tieSeed?: number
}) {
  return runWithinBankEpisode({
    seed: input.seed,
    condition: input.condition ?? 'strong-heterogeneity',
    mode: input.info,
    allocator: input.rank,
    explore: false,
    spec: input.spec,
    priorityOrder: input.order,
    openingZar: input.capital ?? 30,
    admission: input.cap ? 'exposure-cap' : 'accept-all',
    exposureCap: input.cap,
    estimator: input.estimator,
    clockSchedule: input.clockSchedule,
    tieBreak: input.tieBreak ?? (input.order ? 'priority' : 'identifier'),
    tieSeed: input.tieSeed ?? input.seed + 17000,
  })
}

function policyKey(policy: Policy): 'BC' | 'PC' | 'BR' | 'PR' {
  if (policy.info === 'bank' && policy.rank === 'customer-first') return 'BC'
  if (policy.info === 'path' && policy.rank === 'customer-first') return 'PC'
  if (policy.info === 'bank' && policy.rank === 'recovery-aware') return 'BR'
  return 'PR'
}

function contrastFromSeedMeans(rows: Array<{ seed: number; BC: number; PC: number; BR: number; PR: number }>) {
  const C = rows.map((row) => row.PC - row.BC)
  const R = rows.map((row) => row.PR - row.BR)
  const I = rows.map((row) => row.PR - row.BR - (row.PC - row.BC))
  return {
    BC: mean(rows.map((row) => row.BC)),
    PC: mean(rows.map((row) => row.PC)),
    BR: mean(rows.map((row) => row.BR)),
    PR: mean(rows.map((row) => row.PR)),
    C: { t: pairedTInterval(C), boot: pairedBootstrapInterval(C) },
    R: { t: pairedTInterval(R), boot: pairedBootstrapInterval(R) },
    I: { t: pairedTInterval(I), boot: pairedBootstrapInterval(I) },
    seedC: C,
    seedR: R,
    seedI: I,
  }
}

function collectAcceptAll(input: {
  spec: ManuscriptSpec
  condition?: WithinBankCondition
  clockSchedule?: ClockScheduleName
  orders: string[][]
  estimator?: DurationEstimator
  tieBreak?: 'identifier' | 'priority' | 'episode-random' | 'decision-random'
  tieSeedOffset?: number
}) {
  const bySeed = new Map<number, { seed: number; BC: number; PC: number; BR: number; PR: number }>()
  const orderRows: Array<Record<string, string | number>> = []
  for (const seed of SEEDS) bySeed.set(seed, { seed, BC: 0, PC: 0, BR: 0, PR: 0 })
  for (const order of input.orders) {
    const orderMean = { BC: 0, PC: 0, BR: 0, PR: 0 }
    for (const seed of SEEDS) {
      const seedRow = bySeed.get(seed)!
      for (const policy of POLICIES) {
        const episode = runEpisode({
          seed,
          spec: input.spec,
          info: policy.info,
          rank: policy.rank,
          condition: input.condition,
          clockSchedule: input.clockSchedule,
          order: input.tieBreak && input.tieBreak !== 'priority' ? undefined : order,
          estimator: input.estimator,
          tieBreak: input.tieBreak ?? 'priority',
          tieSeed: seed + 17000 + (input.tieSeedOffset ?? 0),
        })
        const key = policyKey(policy)
        seedRow[key] += episode.onTime / input.orders.length
        orderMean[key] += episode.onTime / SEEDS.length
      }
    }
    orderRows.push({ order: order.join(''), ...orderMean, original: order.join('') === FOUR.join('') || order.join('') === SIX.join('') })
  }
  return { seeds: [...bySeed.values()], orders: orderRows, contrast: contrastFromSeedMeans([...bySeed.values()]) }
}

function writeJson(name: string, value: unknown) {
  writeFileSync(join(outDir, name), JSON.stringify(value, null, 2))
}

function svgBars(title: string, labels: string[], values: number[], file: string) {
  const width = 720
  const height = 280
  const max = Math.max(...values.map((value) => Math.abs(value)), 1)
  const bars = labels
    .map((label, index) => {
      const x = 60 + index * ((width - 90) / labels.length)
      const h = (Math.abs(values[index]!) / max) * 160
      const y = values[index]! >= 0 ? 200 - h : 200
      return `<rect x="${x}" y="${y}" width="36" height="${h}" fill="#193652"/><text x="${x}" y="230" font-size="11">${label}</text><text x="${x}" y="${y - 6}" font-size="11">${values[index]!.toFixed(2)}</text>`
    })
    .join('')
  writeFileSync(
    join(figDir, file),
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><text x="24" y="28" font-size="16">${title}</text><line x1="40" y1="200" x2="700" y2="200" stroke="#999"/>${bars}</svg>`
  )
}

const started = Date.now()
const fourOrders = smoke ? [FOUR] : permutations(FOUR)
const sixOrders = smoke ? [SIX] : permutations(SIX)

console.log(`Manuscript reproduction. seeds=${SEEDS[0]}-${SEEDS[SEEDS.length - 1]} smoke=${smoke}`)

const v2Original = collectAcceptAll({ spec: 'manuscript-v2', condition: 'strong-heterogeneity', orders: [FOUR] })
const v2Balanced = collectAcceptAll({ spec: 'manuscript-v2', condition: 'strong-heterogeneity', orders: fourOrders })
const ledgerOriginal = collectAcceptAll({ spec: 'manuscript-v2-ledger', condition: 'strong-heterogeneity', orders: [FOUR] })
const ledgerBalanced = collectAcceptAll({ spec: 'manuscript-v2-ledger', condition: 'strong-heterogeneity', orders: fourOrders })

const worlds: WithinBankCondition[] = ['homogeneous', 'weak-heterogeneity', 'strong-heterogeneity', 'stochastic-clocks']
const v2Worlds = Object.fromEntries(worlds.map((world) => [world, collectAcceptAll({ spec: 'manuscript-v2', condition: world, orders: fourOrders }).contrast]))
const ledgerWorlds = Object.fromEntries(worlds.map((world) => [world, collectAcceptAll({ spec: 'manuscript-v2-ledger', condition: world, orders: fourOrders }).contrast]))

const schedules: ClockScheduleName[] = ['equal', 'customer-only', 'recovery-only', 'aligned', 'opposing']
const mechanism: Record<string, ReturnType<typeof contrastFromSeedMeans>> = {}
for (const schedule of schedules) {
  mechanism[schedule] = collectAcceptAll({ spec: 'manuscript-v2-ledger', clockSchedule: schedule, orders: fourOrders }).contrast
}
function pairedDiff(left: number[], right: number[]) {
  const values = left.map((value, index) => value - right[index]!)
  return { t: pairedTInterval(values), boot: pairedBootstrapInterval(values) }
}

const mechanismDiffs = {
  opposingMinusAligned: pairedDiff(mechanism.opposing!.seedI, mechanism.aligned!.seedI),
  alignedMinusEqual: pairedDiff(mechanism.aligned!.seedI, mechanism.equal!.seedI),
  customerOnlyMinusEqual: pairedDiff(mechanism['customer-only']!.seedI, mechanism.equal!.seedI),
  recoveryOnlyMinusEqual: pairedDiff(mechanism['recovery-only']!.seedI, mechanism.equal!.seedI),
}

const censorEnvs: Array<{ name: string; condition?: WithinBankCondition; clockSchedule?: ClockScheduleName }> = [
  { name: 'equal', clockSchedule: 'equal' },
  { name: 'aligned', clockSchedule: 'aligned' },
  { name: 'opposing', clockSchedule: 'opposing' },
  { name: 'stochastic', condition: 'stochastic-clocks' },
]
const censoring = censorEnvs.map((env) => {
  const completed = collectAcceptAll({ spec: 'manuscript-v2-ledger', condition: env.condition, clockSchedule: env.clockSchedule, orders: fourOrders, estimator: 'completed-mean' })
  const km = collectAcceptAll({ spec: 'manuscript-v2-ledger', condition: env.condition, clockSchedule: env.clockSchedule, orders: fourOrders, estimator: 'km-rmst' })
  return {
    env: env.name,
    completed: completed.contrast,
    km: km.contrast,
    interactionDiff: {
      t: pairedTInterval(km.contrast.seedI.map((value, index) => value - completed.contrast.seedI[index]!)),
      boot: pairedBootstrapInterval(km.contrast.seedI.map((value, index) => value - completed.contrast.seedI[index]!)),
    },
  }
})

function averageTieStreams(tieBreak: 'episode-random' | 'decision-random') {
  const streams = smoke ? 1 : 24
  const bySeed = SEEDS.map((seed) => ({ seed, BC: 0, PC: 0, BR: 0, PR: 0 }))
  for (let stream = 0; stream < streams; stream++) {
    const collected = collectAcceptAll({
      spec: 'manuscript-v2-ledger',
      condition: 'strong-heterogeneity',
      orders: [FOUR],
      tieBreak,
      tieSeedOffset: stream * 97,
    })
    for (let index = 0; index < bySeed.length; index++) {
      bySeed[index]!.BC += collected.seeds[index]!.BC / streams
      bySeed[index]!.PC += collected.seeds[index]!.PC / streams
      bySeed[index]!.BR += collected.seeds[index]!.BR / streams
      bySeed[index]!.PR += collected.seeds[index]!.PR / streams
    }
  }
  return { streams, contrast: contrastFromSeedMeans(bySeed) }
}

const ties = {
  episodeRandom: averageTieStreams('episode-random'),
  decisionRandom: averageTieStreams('decision-random'),
  note: 'Each random rule is averaged over 24 independent tie streams. Episode-random draws one permutation per episode. Decision-random re-randomises at each tied decision. Tie streams are independent of demand and bank outcomes.',
}

function relativeFour(order: string[]): string[] {
  return order.filter((id) => FOUR.includes(id))
}

function diversityRun(spec: ManuscriptSpec) {
  const configs: WithinBankCondition[] = ['strong-heterogeneity', 'path-clone-3', 'path-diversity-3']
  const rows: Array<Record<string, string | number>> = []
  const bySeed: Record<string, number[]> = { baseline: [], clone: [], diversity: [] }
  const orderTotals = sixOrders.map((order) => ({ order: order.join(''), baselineOrder: relativeFour(order).join(''), baseline: 0, clone: 0, diversity: 0 }))
  for (const seed of SEEDS) {
    let baseline = 0
    let clone = 0
    let diversity = 0
    for (let index = 0; index < sixOrders.length; index++) {
      const order = sixOrders[index]!
      const baseOrder = relativeFour(order)
      const baseOnTime = runEpisode({ seed, spec, info: 'path', rank: 'recovery-aware', condition: 'strong-heterogeneity', order: baseOrder }).onTime
      const cloneOnTime = runEpisode({ seed, spec, info: 'path', rank: 'recovery-aware', condition: 'path-clone-3', order }).onTime
      const diversityOnTime = runEpisode({ seed, spec, info: 'path', rank: 'recovery-aware', condition: 'path-diversity-3', order }).onTime
      baseline += baseOnTime / sixOrders.length
      clone += cloneOnTime / sixOrders.length
      diversity += diversityOnTime / sixOrders.length
      orderTotals[index]!.baseline += baseOnTime / SEEDS.length
      orderTotals[index]!.clone += cloneOnTime / SEEDS.length
      orderTotals[index]!.diversity += diversityOnTime / SEEDS.length
    }
    bySeed.baseline!.push(baseline)
    bySeed.clone!.push(clone)
    bySeed.diversity!.push(diversity)
  }
  rows.push(...orderTotals)
  return {
    rows,
    baseline: mean(bySeed.baseline!),
    clone: mean(bySeed.clone!),
    diversity: mean(bySeed.diversity!),
    cloneMinusBaseline: { t: pairedTInterval(bySeed.clone!.map((value, index) => value - bySeed.baseline![index]!)), boot: pairedBootstrapInterval(bySeed.clone!.map((value, index) => value - bySeed.baseline![index]!)) },
    diversityMinusBaseline: { t: pairedTInterval(bySeed.diversity!.map((value, index) => value - bySeed.baseline![index]!)), boot: pairedBootstrapInterval(bySeed.diversity!.map((value, index) => value - bySeed.baseline![index]!)) },
    diversityMinusClone: { t: pairedTInterval(bySeed.diversity!.map((value, index) => value - bySeed.clone![index]!)), boot: pairedBootstrapInterval(bySeed.diversity!.map((value, index) => value - bySeed.clone![index]!)) },
    bankPools: {
      strong: worldFor('strong-heterogeneity').banks,
      clone: worldFor('path-clone-3').banks,
      diversity: worldFor('path-diversity-3').banks,
      addedBank: worldFor('bank-diversity-3').banks,
    },
  }
}

console.log('Running diversity orders...')
const diversityV2 = smoke ? null : diversityRun('manuscript-v2')
const diversityLedger = diversityRun('manuscript-v2-ledger')

function admissionPoint(spec: ManuscriptSpec, orders: string[][], capital: number, cap: number, info: InfoMode, rank: AllocatorRule) {
  const seedRows = SEEDS.map((seed) => {
    let presented = 0
    let accepted = 0
    let refused = 0
    let onTime = 0
    let unfunded = 0
    let late = 0
    let count = 0
    let paid = 0
    let capitalHours = 0
    let idle = 0
    let recovered = 0
    let redeployed = 0
    let outstanding = 0
    let meanOutstanding = 0
    let outstandingAccepted = 0
    let failed = 0
    for (const order of orders) {
      const episode = runEpisode({ seed, spec, info, rank, capital, cap, order, condition: 'strong-heterogeneity' })
      presented += episode.presented
      accepted += episode.accepted
      refused += episode.refused
      onTime += episode.onTime
      unfunded += episode.unfunded
      late += episode.late
      count += episode.acceptedCount
      paid += episode.onTimeCount
      capitalHours += episode.capitalHours
      idle += episode.idleCapitalHours
      recovered += episode.capitalRecovered
      redeployed += episode.capitalRedeployed
      outstanding += episode.outstanding
      meanOutstanding += episode.meanOutstanding
      outstandingAccepted += episode.outstandingAccepted
      if (episode.amountReliability + 1e-12 < 1 || episode.countReliability + 1e-12 < 1) failed += 1
    }
    const n = orders.length
    return {
      seed,
      presented: presented / n,
      accepted: accepted / n,
      refused: refused / n,
      onTime: onTime / n,
      unfunded: unfunded / n,
      late: late / n,
      count: count / n,
      paid: paid / n,
      capitalHours: capitalHours / n,
      idle: idle / n,
      recovered: recovered / n,
      redeployed: redeployed / n,
      outstanding: outstanding / n,
      meanOutstanding: meanOutstanding / n,
      outstandingAccepted: outstandingAccepted / n,
      failed: failed / n,
      amountNum: onTime,
      amountDen: accepted,
      countNum: paid,
      countDen: count,
    }
  })
  const amount = aggregateRatioInterval(seedRows.map((row) => ({ numerator: row.amountNum, denominator: row.amountDen })), smoke ? 200 : 20000, 17)
  const count = aggregateRatioInterval(seedRows.map((row) => ({ numerator: row.countNum, denominator: row.countDen })), smoke ? 200 : 20000, 17)
  const failedEpisodes = seedRows.filter((row) => row.amountNum + 1e-12 < row.amountDen || row.countNum + 1e-12 < row.countDen).length
  return {
    capital,
    cap,
    info,
    rank,
    presented: mean(seedRows.map((row) => row.presented)),
    accepted: mean(seedRows.map((row) => row.accepted)),
    refused: mean(seedRows.map((row) => row.refused)),
    onTime: mean(seedRows.map((row) => row.onTime)),
    unfunded: mean(seedRows.map((row) => row.unfunded)),
    late: mean(seedRows.map((row) => row.late)),
    amountReliability: amount.mean,
    countReliability: count.mean,
    amountLo: amount.lo,
    countLo: count.lo,
    failedEpisodes,
    episodeFailure: episodeFailureBound(failedEpisodes, SEEDS.length),
    capitalHours: mean(seedRows.map((row) => row.capitalHours)),
    idleCapitalHours: mean(seedRows.map((row) => row.idle)),
    recovered: mean(seedRows.map((row) => row.recovered)),
    redeployed: mean(seedRows.map((row) => row.redeployed)),
    outstanding: mean(seedRows.map((row) => row.outstanding)),
    meanOutstanding: mean(seedRows.map((row) => row.meanOutstanding)),
    outstandingAccepted: mean(seedRows.map((row) => row.outstandingAccepted)),
    observed99: amount.mean + 1e-12 >= 0.99 && count.mean + 1e-12 >= 0.99,
    supported99: amount.lo + 1e-12 >= 0.99 && count.lo + 1e-12 >= 0.99 && !amount.zeroFailureSample && !count.zeroFailureSample,
    zeroFailureSample: amount.zeroFailureSample || count.zeroFailureSample,
  }
}

console.log('Running admission tables...')
const table5 = [26, 30, 32, 34].map((cap) => admissionPoint('manuscript-v2', [FOUR], 30, cap, 'path', 'customer-first'))
const table5Ledger = [26, 30, 32, 34].map((cap) => admissionPoint('manuscript-v2-ledger', [FOUR], 30, cap, 'path', 'customer-first'))
const kh = [
  { capital: 30, cap: 26 },
  { capital: 30, cap: 30 },
  { capital: 70, cap: 60 },
]
const table5A = []
const table5ALedger = []
for (const point of kh) {
  for (const policy of POLICIES) {
    table5A.push(admissionPoint('manuscript-v2', fourOrders, point.capital, point.cap, policy.info, policy.rank))
    table5ALedger.push(admissionPoint('manuscript-v2-ledger', fourOrders, point.capital, point.cap, policy.info, policy.rank))
  }
}

const passCounts = { v2: {} as Record<string, number>, ledger: {} as Record<string, number> }
for (const cap of [26, 30, 60]) {
  const capital = cap === 60 ? 70 : 30
  let v2 = 0
  let ledger = 0
  for (const order of fourOrders) {
    const a = admissionPoint('manuscript-v2', [order], capital, cap, 'path', 'customer-first')
    const b = admissionPoint('manuscript-v2-ledger', [order], capital, cap, 'path', 'customer-first')
    if (a.observed99) v2 += 1
    if (b.observed99) ledger += 1
  }
  passCounts.v2[`${capital}/${cap}`] = v2
  passCounts.ledger[`${capital}/${cap}`] = ledger
}

const frontierCaps = smoke ? [26, 30, 60] : [26, 30, 32, 34, 36, 40, 45, 50, 55, 60, 70, 80]
const frontier = {
  v2Original: [] as Array<Record<string, unknown>>,
  ledgerOriginal: [] as Array<Record<string, unknown>>,
  ledgerOrderAveraged: [] as Array<Record<string, unknown>>,
}
for (const capital of smoke ? [30, 70] : [30, 45, 70, 90]) {
  for (const cap of frontierCaps) {
    frontier.v2Original.push({
      spec: 'manuscript-v2',
      order: 'original',
      learned: admissionPoint('manuscript-v2', [FOUR], capital, cap, 'path', 'customer-first'),
      informed: admissionPoint('manuscript-v2', [FOUR], capital, cap, 'clairvoyant-current', 'customer-first'),
    })
    frontier.ledgerOriginal.push({
      spec: 'manuscript-v2-ledger',
      order: 'original',
      learned: admissionPoint('manuscript-v2-ledger', [FOUR], capital, cap, 'path', 'customer-first'),
      informed: admissionPoint('manuscript-v2-ledger', [FOUR], capital, cap, 'clairvoyant-current', 'customer-first'),
    })
    frontier.ledgerOrderAveraged.push({
      spec: 'manuscript-v2-ledger',
      order: 'order-averaged',
      learned: admissionPoint('manuscript-v2-ledger', fourOrders, capital, cap, 'path', 'customer-first'),
      informed: admissionPoint('manuscript-v2-ledger', fourOrders, capital, cap, 'clairvoyant-current', 'customer-first'),
    })
  }
}

const v2MatchedEqual = collectAcceptAll({ spec: 'manuscript-v2', clockSchedule: 'equal', orders: fourOrders }).contrast
const v2MatchedOpposing = collectAcceptAll({ spec: 'manuscript-v2', clockSchedule: 'opposing', orders: fourOrders }).contrast
const v2MatchedClockChange = {
  equal: v2MatchedEqual.I.t.mean,
  opposing: v2MatchedOpposing.I.t.mean,
  change: pairedTInterval(v2MatchedOpposing.seedI.map((value, index) => value - v2MatchedEqual.seedI[index]!)),
  changeBoot: pairedBootstrapInterval(v2MatchedOpposing.seedI.map((value, index) => value - v2MatchedEqual.seedI[index]!)),
}

const theory = spawnSync('pnpm', ['exec', 'tsx', 'research/scripts/paper-theory.ts'], { cwd: root, encoding: 'utf8' })
if (theory.status !== 0) {
  process.stderr.write(theory.stdout || '')
  process.stderr.write(theory.stderr || '')
  throw new Error('theory check failed')
}

writeFileSync(join(outDir, 'v2-original.json'), JSON.stringify(v2Original.contrast, null, 2))
writeFileSync(join(outDir, 'v2-balanced.json'), JSON.stringify({ contrast: v2Balanced.contrast, worlds: v2Worlds }, null, 2))
writeFileSync(join(outDir, 'ledger-balanced.json'), JSON.stringify({ original: ledgerOriginal.contrast, balanced: ledgerBalanced.contrast, worlds: ledgerWorlds }, null, 2))
writeFileSync(join(outDir, 'priorities.csv'), csv(v2Balanced.orders.map((row) => ({ ...row, spec: 'manuscript-v2' }))))
writeFileSync(join(outDir, 'priorities-ledger.csv'), csv(ledgerBalanced.orders.map((row) => ({ ...row, spec: 'manuscript-v2-ledger' }))))
writeJson('mechanism.json', { schedules: mechanism, diffs: mechanismDiffs })
writeJson('censoring.json', censoring)
writeJson('ties.json', ties)
writeJson('diversity.json', { v2: diversityV2, ledger: diversityLedger, sixOrders: sixOrders.length })
writeJson('table5.json', { v2: table5, ledger: table5Ledger })
writeJson('table5a.json', { v2: table5A, ledger: table5ALedger, passCounts })
writeJson('frontier.json', frontier)
writeJson('matched-clock.json', { equal: v2MatchedEqual, opposing: v2MatchedOpposing, change: v2MatchedClockChange })

svgBars(
  'Ledger-corrected interaction by clock schedule',
  schedules,
  schedules.map((schedule) => mechanism[schedule]!.I.t.mean),
  'mechanism-interaction.svg'
)
svgBars(
  'Diversity minus clone, path recovery-first',
  ['clone-base', 'div-base', 'div-clone'],
  [
    diversityLedger.cloneMinusBaseline.t.mean,
    diversityLedger.diversityMinusBaseline.t.mean,
    diversityLedger.diversityMinusClone.t.mean,
  ],
  'diversity.svg'
)

const headlines = {
  sourceRevision: spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim(),
  node: process.version,
  smoke,
  seeds: `${SEEDS[0]}-${SEEDS[SEEDS.length - 1]}`,
  evaluationSeedsClosed: true,
  v2: {
    originalInteraction: v2Original.contrast.I.t.mean,
    orderAveragedInteraction: v2Balanced.contrast.I.t.mean,
    recoveryFirstPathAdvantage: v2Balanced.contrast.R.t.mean,
    customerFirstPathAdvantage: v2Balanced.contrast.C.t.mean,
    matchedClockInteractionChange: v2MatchedClockChange.change.mean,
  },
  ledger: {
    originalInteraction: ledgerOriginal.contrast.I.t.mean,
    orderAveragedInteraction: ledgerBalanced.contrast.I.t.mean,
    recoveryFirstPathAdvantage: ledgerBalanced.contrast.R.t.mean,
  },
  mechanism: {
    alignedInteraction: mechanism.aligned!.I.t.mean,
    opposingInteraction: mechanism.opposing!.I.t.mean,
    opposingMinusAligned: mechanismDiffs.opposingMinusAligned.t,
  },
  passCounts,
  elapsedSec: (Date.now() - started) / 1000,
}
writeJson('headlines.json', headlines)

const files = [
  'headlines.json',
  'v2-original.json',
  'v2-balanced.json',
  'ledger-balanced.json',
  'priorities.csv',
  'priorities-ledger.csv',
  'mechanism.json',
  'censoring.json',
  'ties.json',
  'diversity.json',
  'table5.json',
  'table5a.json',
  'frontier.json',
  'matched-clock.json',
  'theory.json',
]
writeJson(
  'manifest.json',
  {
    command: 'pnpm research:paper',
    sourceRevision: headlines.sourceRevision,
    runtime: {
      node: process.version,
      platform: process.platform,
      pnpm: spawnSync('pnpm', ['-v'], { cwd: root, encoding: 'utf8' }).stdout.trim(),
      canonicalNode: '22',
    },
    specifications: ['archived', 'manuscript-v2', 'manuscript-v2-ledger'],
    recommendedSpecification: 'manuscript-v2-ledger',
    seeds: SEEDS,
    evaluationSeeds: '7000-7099 closed',
    checksums: Object.fromEntries(files.map((file) => [file, sha256(join(outDir, file))])),
    tables: {
      'V2 original interaction': 'v2-original.json',
      'V2 order-averaged Table 2': 'v2-balanced.json',
      '24 priorities': 'priorities.csv',
      'Table 5': 'table5.json',
      'Table 5A': 'table5a.json',
      mechanism: 'mechanism.json',
      censoring: 'censoring.json',
      diversity: 'diversity.json',
      frontier: 'frontier.json',
      'matched-clock interaction change': 'matched-clock.json',
      theory: 'theory.json',
    },
    figures: {
      'mechanism-interaction.svg': 'mechanism.json',
      'diversity.svg': 'diversity.json',
    },
    reviewerAccess:
      'External reviewers can reproduce the research from the four simulator modules, this runner and the development seeds. That path does not require production credentials, live routing or a commercial licence to the desk engine. The repository licence is unchanged. No external archive is published by this pass.',
  }
)

console.log(JSON.stringify(headlines, null, 2))
console.log(`Wrote ${outDir}`)
