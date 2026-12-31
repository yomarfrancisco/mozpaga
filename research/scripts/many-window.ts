/**
 * Exact finite-horizon solver for the many-window reusable-capital model.
 * Research only. Does not run the empirical simulator or open evaluation seeds.
 *
 * Baseline results from commit 354e12f6 are preserved under
 * research/results/theory/baseline-354e12f6/.
 *
 *   pnpm research:theory
 *   pnpm research:theory:smoke
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(root, 'research', 'results', 'theory')
const smoke = process.argv.includes('--smoke')

export type ExposureRule = 'none' | 'payment' | 'recovery' | 'cumulative'

export type LagAtom = { lag: number; p: number }

export type RecoveryLaw = {
  q1: number
  q2: number
}

export type Instance = {
  windows: number
  demand: number[]
  capital: number
  bankCap: number
  exposureCap: number
  lags: LagAtom[]
  exposureRule: ExposureRule
  /** @deprecated Use exposureRule. Kept only so older call sites fail loudly if mis-set. */
  exposureReleasesOnPayment?: boolean
  recovery?: RecoveryLaw
}

type State = {
  window: number
  liquid: number
  pipe: number[]
  bankLeft: number
  fundedTotal: number
}

const INF = 1_000_000

function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let value = 1
  for (let i = 1; i <= k; i++) value = (value * (n - k + i)) / i
  return value
}

export function binomPmf(m: number, j: number, q: number): number {
  if (m === 0) return j === 0 ? 1 : 0
  if (q <= 0) return j === 0 ? 1 : 0
  if (q >= 1) return j === m ? 1 : 0
  return comb(m, j) * q ** j * (1 - q) ** (m - j)
}

export function lagsFromRecovery(law: RecoveryLaw, lostLag = 99): LagAtom[] {
  const atoms: LagAtom[] = []
  if (law.q1 > 0) atoms.push({ lag: 1, p: law.q1 })
  if (law.q2 > 0) atoms.push({ lag: 2, p: law.q2 })
  const lost = Math.max(0, 1 - law.q1 - law.q2)
  if (lost > 0) atoms.push({ lag: lostLag, p: lost })
  if (atoms.length === 0) atoms.push({ lag: lostLag, p: 1 })
  return atoms
}

export function maxLag(lags: LagAtom[]): number {
  return Math.max(1, ...lags.map((atom) => atom.lag))
}

function normalizeInstance(raw: Instance): Instance {
  const lags = raw.lags?.length ? raw.lags : lagsFromRecovery(raw.recovery ?? { q1: 1, q2: 0 })
  let exposureRule = raw.exposureRule
  if (!exposureRule) {
    exposureRule = raw.exposureReleasesOnPayment ? 'payment' : raw.exposureCap >= INF ? 'none' : 'cumulative'
  }
  return { ...raw, lags, exposureRule }
}

function key(state: State): string {
  return `${state.window}|${state.liquid}|${state.pipe.join(',')}|${state.bankLeft}|${state.fundedTotal}`
}

function lagOutcomes(funded: number, lags: LagAtom[]): Array<{ p: number; counts: number[] }> {
  const outcomes: Array<{ p: number; counts: number[] }> = []
  const counts = Array.from({ length: lags.length }, () => 0)
  const walk = (index: number, remaining: number, probability: number) => {
    if (index === lags.length - 1) {
      counts[index] = remaining
      const p = probability * lags[index].p ** remaining
      if (p > 0) outcomes.push({ p: p * multinomial(funded, counts), counts: counts.slice() })
      return
    }
    for (let take = 0; take <= remaining; take++) {
      counts[index] = take
      walk(index + 1, remaining - take, probability * lags[index].p ** take)
    }
  }
  walk(0, funded, 1)
  return outcomes
}

function multinomial(n: number, counts: number[]): number {
  let value = 1
  let left = n
  for (const count of counts) {
    value *= comb(left, count)
    left -= count
  }
  return value
}

function outstanding(state: State): number {
  return state.pipe.reduce((sum, value) => sum + value, 0)
}

function exposureLeft(instance: Instance, state: State): number {
  if (instance.exposureRule === 'none' || instance.exposureCap >= INF) return INF
  if (instance.exposureRule === 'payment') return instance.exposureCap
  if (instance.exposureRule === 'recovery') return Math.max(0, instance.exposureCap - outstanding(state))
  return Math.max(0, instance.exposureCap - state.fundedTotal)
}

function feasibleFund(instance: Instance, state: State, demand: number): number {
  return Math.max(0, Math.min(demand, state.liquid, state.bankLeft, exposureLeft(instance, state)))
}

function advance(instance: Instance, state: State, funded: number, counts: number[]): State {
  const horizon = Math.max(1, maxLag(instance.lags) - 1)
  const nextPipe = Array.from({ length: horizon }, () => 0)
  for (let j = 0; j < horizon - 1; j++) nextPipe[j] = state.pipe[j + 1] ?? 0
  let returningNowFromNew = 0
  for (let i = 0; i < instance.lags.length; i++) {
    const lag = instance.lags[i].lag
    const count = counts[i] ?? 0
    if (lag <= 1) returningNowFromNew += count
    else if (lag - 2 < horizon) nextPipe[lag - 2] += count
  }
  return {
    window: state.window + 1,
    liquid: state.liquid - funded + (state.pipe[0] ?? 0) + returningNowFromNew,
    pipe: nextPipe,
    bankLeft: state.bankLeft - funded,
    fundedTotal: state.fundedTotal + funded,
  }
}

function emptyPipe(instance: Instance): number[] {
  return Array.from({ length: Math.max(1, maxLag(instance.lags) - 1) }, () => 0)
}

export function solveExact(raw: Instance): { value: number; greedyValue: number; states: number } {
  const instance = normalizeInstance(raw)
  const memo = new Map<string, number>()
  let states = 0
  const outcomeCache = new Map<number, Array<{ p: number; counts: number[] }>>()
  const outcomesFor = (funded: number) => {
    const cached = outcomeCache.get(funded)
    if (cached) return cached
    const computed = lagOutcomes(funded, instance.lags)
    outcomeCache.set(funded, computed)
    return computed
  }

  const valueOf = (state: State): number => {
    if (state.window >= instance.windows) return 0
    const cached = memo.get(key(state))
    if (cached !== undefined) return cached
    states += 1
    const demand = instance.demand[state.window] ?? 0
    const cap = feasibleFund(instance, state, demand)
    let best = 0
    for (let funded = 0; funded <= cap; funded++) {
      let continuation = 0
      for (const outcome of outcomesFor(funded)) {
        continuation += outcome.p * valueOf(advance(instance, state, funded, outcome.counts))
      }
      best = Math.max(best, funded + continuation)
    }
    memo.set(key(state), best)
    return best
  }

  const greedyOf = (state: State): number => {
    if (state.window >= instance.windows) return 0
    const demand = instance.demand[state.window] ?? 0
    const funded = feasibleFund(instance, state, demand)
    let continuation = 0
    for (const outcome of outcomesFor(funded)) {
      continuation += outcome.p * greedyOf(advance(instance, state, funded, outcome.counts))
    }
    return funded + continuation
  }

  const start: State = {
    window: 0,
    liquid: instance.capital,
    pipe: emptyPipe(instance),
    bankLeft: instance.bankCap,
    fundedTotal: 0,
  }
  return { value: valueOf(start), greedyValue: greedyOf(start), states }
}

export function twoWindowFormula(n: number, k: number, M: number, q: number): number {
  const m = Math.min(n, k, M)
  let total = 0
  for (let s = 0; s <= m; s++) total += binomPmf(m, s, q) * Math.min(m + n, M, k + s)
  return total
}

export function capitalForTarget(values: number[], target: number, tolerance = 0): number | null {
  for (let k = 0; k < values.length; k++) {
    if (values[k] + 1e-12 >= target - tolerance) return k
  }
  return null
}

export function slidingWindowCapital(demand: number[], lag: number): number {
  let best = 0
  for (let t = 0; t < demand.length; t++) {
    let sum = 0
    for (let s = Math.max(0, t - lag + 1); s <= t; s++) sum += demand[s] ?? 0
    best = Math.max(best, sum)
  }
  return best
}

function constantDemand(windows: number, n: number): number[] {
  return Array.from({ length: windows }, () => n)
}

function makeInstance(partial: Partial<Instance> & Pick<Instance, 'windows' | 'capital'>): Instance {
  const demand = partial.demand ?? constantDemand(partial.windows, partial.demand?.[0] ?? 4)
  return normalizeInstance({
    demand,
    bankCap: partial.bankCap ?? INF,
    exposureCap: partial.exposureCap ?? INF,
    lags: partial.lags ?? lagsFromRecovery(partial.recovery ?? { q1: 1, q2: 0 }),
    exposureRule: partial.exposureRule ?? 'none',
    ...partial,
  })
}

function solvePair(base: Omit<Instance, 'lags' | 'capital'> & { capital: number }, bankLags: LagAtom[], pathLags: LagAtom[]) {
  const bank = solveExact({ ...base, lags: bankLags })
  const path = solveExact({ ...base, lags: pathLags })
  return { bank, path, premium: path.value - bank.value }
}

function premiumCurve(
  windows: number,
  demand: number[],
  bankCap: number,
  bankLags: LagAtom[],
  pathLags: LagAtom[],
  maxK: number,
  exposureRule: ExposureRule = 'none',
  exposureCap = INF,
) {
  const rows = []
  for (let capital = 0; capital <= maxK; capital++) {
    const solved = solvePair(
      {
        windows,
        demand,
        capital,
        bankCap,
        exposureCap,
        exposureRule,
      },
      bankLags,
      pathLags,
    )
    rows.push({
      capital,
      bank: solved.bank.value,
      path: solved.path.value,
      premium: solved.premium,
      bankGreedyGap: solved.bank.value - solved.bank.greedyValue,
      pathGreedyGap: solved.path.value - solved.path.greedyValue,
    })
  }
  return rows
}

function peakCapitals(rows: Array<{ capital: number; premium: number }>): number[] {
  const peak = Math.max(...rows.map((row) => row.premium))
  return rows.filter((row) => Math.abs(row.premium - peak) <= 1e-12).map((row) => row.capital)
}

function reproduceProposition2() {
  const failures: string[] = []
  let checks = 0
  const nMax = smoke ? 3 : 6
  for (let n = 1; n <= nMax; n++) {
    for (let M = 1; M <= 2 * n + 2; M++) {
      for (let k = 0; k <= 2 * n + 2; k++) {
        for (const q of [0, 0.5, 1]) {
          checks += 1
          const formula = twoWindowFormula(n, k, M, q)
          const solved = solveExact(
            makeInstance({
              windows: 2,
              demand: [n, n],
              capital: k,
              bankCap: M,
              exposureCap: M,
              exposureRule: 'cumulative',
              recovery: { q1: q, q2: 0 },
            }),
          )
          if (Math.abs(formula - solved.value) > 1e-9) {
            failures.push(`T=2 mismatch n=${n} k=${k} M=${M} q=${q}: formula ${formula} solver ${solved.value}`)
          }
        }
      }
    }
  }
  return { checks, failures, passed: failures.length === 0 }
}

function greedyAudit() {
  const failures: string[] = []
  let checks = 0
  const windowsMax = smoke ? 3 : 4
  const demandPatterns = smoke
    ? [constantDemand(3, 2), [1, 3, 1], [3, 0, 2]]
    : [constantDemand(3, 2), constantDemand(4, 2), [1, 3, 1], [3, 0, 2, 1], [2, 2, 1, 1], [0, 2, 0, 3]]
  const lagLaws: LagAtom[][] = [
    [{ lag: 1, p: 1 }],
    [
      { lag: 1, p: 0.5 },
      { lag: 2, p: 0.5 },
    ],
    [{ lag: 2, p: 1 }],
    [
      { lag: 1, p: 0.25 },
      { lag: 3, p: 0.75 },
    ],
    [{ lag: 3, p: 1 }],
  ]
  for (const demand of demandPatterns) {
    const windows = demand.length
    if (windows > windowsMax && smoke) continue
    const total = demand.reduce((sum, value) => sum + value, 0)
    for (let capital = 0; capital <= 5; capital++) {
      for (const bankCap of [INF, total, Math.max(1, total - 1), 2]) {
        for (const lags of lagLaws) {
          for (const exposureRule of ['none', 'payment', 'recovery', 'cumulative'] as ExposureRule[]) {
            const exposureCap = exposureRule === 'none' ? INF : 2
            checks += 1
            const solved = solveExact(
              makeInstance({
                windows,
                demand,
                capital,
                bankCap,
                exposureCap,
                exposureRule,
                lags,
              }),
            )
            if (solved.value - solved.greedyValue > 1e-9) {
              failures.push(
                `greedy suboptimal demand=${demand.join(',')} K=${capital} B=${bankCap} H=${exposureCap} rule=${exposureRule} lags=${JSON.stringify(lags)} opt=${solved.value} greedy=${solved.greedyValue}`,
              )
            }
          }
        }
      }
    }
  }
  return { checks, failures: failures.slice(0, 20), failureCount: failures.length, passed: failures.length === 0 }
}

function exposureExperiment() {
  const common = {
    windows: 3,
    demand: [1, 1, 1],
    capital: 1,
    bankCap: INF,
    exposureCap: 1,
    lags: [{ lag: 2, p: 1 }],
  }
  const recovery = solveExact(makeInstance({ ...common, exposureRule: 'recovery' }))
  const payment = solveExact(makeInstance({ ...common, exposureRule: 'payment' }))
  const cumulative = solveExact(makeInstance({ ...common, exposureRule: 'cumulative' }))
  const bankOnly = solveExact(makeInstance({ ...common, exposureRule: 'none', bankCap: 1 }))

  const difference = {
    windows: 3,
    demand: [1, 1, 1],
    capital: 2,
    bankCap: INF,
    exposureCap: 1,
    lags: [{ lag: 2, p: 1 }],
  }
  const recoveryDiff = solveExact(makeInstance({ ...difference, exposureRule: 'recovery' }))
  const paymentDiff = solveExact(makeInstance({ ...difference, exposureRule: 'payment' }))
  const cumulativeDiff = solveExact(makeInstance({ ...difference, exposureRule: 'cumulative' }))

  return {
    recoveryLinkedK1H1Lag2: recovery.value,
    paymentLinkedK1H1Lag2: payment.value,
    cumulativeExposureK1H1Lag2: cumulative.value,
    cumulativeBankAllowanceK1B1: bankOnly.value,
    recoveryLinkedPermitsWindows1And3: recovery.value === 2,
    differenceExample: {
      capital: 2,
      exposureCap: 1,
      lag: 2,
      paymentLinked: paymentDiff.value,
      recoveryLinked: recoveryDiff.value,
      cumulativeExposure: cumulativeDiff.value,
      paymentExceedsRecovery: paymentDiff.value > recoveryDiff.value,
    },
  }
}

function capitalEquivalenceAudit() {
  const cases = [
    { demand: [3, 3, 1, 1], lag: 2 },
    { demand: [2, 2, 2, 2], lag: 2 },
    { demand: [2, 2, 2], lag: 3 },
    { demand: [1, 0, 4, 1], lag: 2 },
    { demand: [4, 1, 1], lag: 2 },
    { demand: [1, 1], lag: 3 },
  ]
  return cases.map((item) => {
    const pathNeed = slidingWindowCapital(item.demand, 1)
    const bankNeed = slidingWindowCapital(item.demand, item.lag)
    const total = item.demand.reduce((sum, value) => sum + value, 0)
    const pathValue = solveExact(
      makeInstance({
        windows: item.demand.length,
        demand: item.demand,
        capital: pathNeed,
        lags: [{ lag: 1, p: 1 }],
      }),
    ).value
    const bankValue = solveExact(
      makeInstance({
        windows: item.demand.length,
        demand: item.demand,
        capital: bankNeed,
        lags: [{ lag: item.lag, p: 1 }],
      }),
    ).value
    const bankShort = solveExact(
      makeInstance({
        windows: item.demand.length,
        demand: item.demand,
        capital: Math.max(0, bankNeed - 1),
        lags: [{ lag: item.lag, p: 1 }],
      }),
    ).value
    return {
      demand: item.demand,
      lag: item.lag,
      pathCapital: pathNeed,
      bankCapital: bankNeed,
      equivalent: bankNeed - pathNeed,
      pathFulfills: Math.abs(pathValue - total) < 1e-9,
      bankFulfills: Math.abs(bankValue - total) < 1e-9,
      bankShortFails: bankNeed === 0 || bankShort + 1e-9 < total,
    }
  })
}

function imperfectInformationCurves() {
  const bankLags = [
    { lag: 1, p: 0.4 },
    { lag: 2, p: 0.6 },
  ]
  const pathLags = [
    { lag: 1, p: 0.7 },
    { lag: 2, p: 0.3 },
  ]
  const specs = smoke
    ? [{ name: 't3_n3', windows: 3, n: 3, maxK: 6 }]
    : [
        { name: 't3_n3', windows: 3, n: 3, maxK: 8 },
        { name: 't4_n2', windows: 4, n: 2, maxK: 6 },
        { name: 't5_n2', windows: 5, n: 2, maxK: 6 },
      ]
  return Object.fromEntries(
    specs.map((spec) => {
      const rows = premiumCurve(spec.windows, constantDemand(spec.windows, spec.n), INF, bankLags, pathLags, spec.maxK)
      const total = spec.windows * spec.n
      const exactBank = capitalForTarget(
        rows.map((row) => row.bank),
        total,
      )
      const exactPath = capitalForTarget(
        rows.map((row) => row.path),
        total,
      )
      const approx = total - 0.25
      return [
        spec.name,
        {
          qBank: 0.4,
          qPath: 0.7,
          rows,
          peaks: peakCapitals(rows),
          exactFullDemandBankCapital: exactBank,
          exactFullDemandPathCapital: exactPath,
          exactCapitalEquivalent: exactBank === null || exactPath === null ? null : exactBank - exactPath,
          approxTarget: approx,
          approxBankCapital: capitalForTarget(
            rows.map((row) => row.bank),
            approx,
          ),
          approxPathCapital: capitalForTarget(
            rows.map((row) => row.path),
            approx,
          ),
        },
      ]
    }),
  )
}

function reliabilityTable() {
  // Deterministic lag-2 bank recovery, path lag 1, constant demand.
  // Exact full fulfilment, expected throughput and fulfilled-demand fraction are reported separately.
  const windows = 4
  const n = 2
  const demand = constantDemand(windows, n)
  const total = windows * n
  const rows = []
  for (let capital = 0; capital <= 4; capital++) {
    const bank = solveExact(makeInstance({ windows, demand, capital, lags: [{ lag: 2, p: 1 }] }))
    const path = solveExact(makeInstance({ windows, demand, capital, lags: [{ lag: 1, p: 1 }] }))
    rows.push({
      capital,
      bankExpectedThroughput: bank.value,
      pathExpectedThroughput: path.value,
      bankDemandFraction: bank.value / total,
      pathDemandFraction: path.value / total,
      bankFullFulfilment: bank.value + 1e-12 >= total,
      pathFullFulfilment: path.value + 1e-12 >= total,
      acceptedInvoiceReliability: 1,
    })
  }
  return {
    note: 'Under sufficient slack and accept-or-refuse funding, every accepted invoice is funded and pays on time. Conditional reliability is therefore 1. Expected throughput, full-fulfilment probability and demand fraction remain distinct.',
    rows,
  }
}

function unimodalityCounterexample() {
  const demand = [3, 3, 1, 1]
  const rows = premiumCurve(
    4,
    demand,
    INF,
    [
      { lag: 1, p: 0.5 },
      { lag: 2, p: 0.5 },
    ],
    [{ lag: 1, p: 1 }],
    6,
  )
  return {
    demand,
    rows,
    fallsThenRises: rows[2].premium < rows[1].premium && rows[3].premium > rows[2].premium,
  }
}

function run() {
  mkdirSync(outDir, { recursive: true })
  const started = Date.now()
  const proposition2 = reproduceProposition2()
  const greedy = greedyAudit()
  const exposure = exposureExperiment()
  const capitalAudit = capitalEquivalenceAudit()
  const imperfect = imperfectInformationCurves()
  const reliability = reliabilityTable()
  const unimodal = unimodalityCounterexample()

  const curves = smoke
    ? {
        t3: premiumCurve(
          3,
          [3, 3, 3],
          INF,
          [
            { lag: 1, p: 0.5 },
            { lag: 2, p: 0.5 },
          ],
          [{ lag: 1, p: 1 }],
          6,
        ),
      }
    : {
        t2_n4_M8: premiumCurve(
          2,
          [4, 4],
          8,
          [{ lag: 1, p: 0.5 }, { lag: 2, p: 0.5 }],
          [{ lag: 1, p: 1 }],
          8,
          'cumulative',
          8,
        ),
        t3_n3_Munb: premiumCurve(
          3,
          [3, 3, 3],
          INF,
          [
            { lag: 1, p: 0.5 },
            { lag: 2, p: 0.5 },
          ],
          [{ lag: 1, p: 1 }],
          9,
        ),
        t4_n2_Munb: premiumCurve(
          4,
          [2, 2, 2, 2],
          INF,
          [
            { lag: 1, p: 0.5 },
            { lag: 2, p: 0.5 },
          ],
          [{ lag: 1, p: 1 }],
          8,
        ),
      }

  const report = {
    generatedAt: new Date().toISOString(),
    smoke,
    baselineCommit: '354e12f6ba9853bb4f0a17001e5c454ceef633c0',
    proposition2,
    greedy,
    exposure,
    capitalEquivalenceAudit: capitalAudit,
    imperfectInformation: imperfect,
    reliability,
    unimodalityCounterexample: unimodal,
    curves,
    curveSummary: Object.fromEntries(
      Object.entries(curves).map(([name, rows]) => [
        name,
        {
          peaks: peakCapitals(rows),
          maxPremium: Math.max(...rows.map((row) => row.premium)),
        },
      ]),
    ),
    twoWindowCapitalEquivalent: {
      target: 8,
      bankCapital: 8,
      pathCapital: 4,
      equivalent: 4,
    },
    elapsedMs: Date.now() - started,
  }

  const file = join(outDir, smoke ? 'correction-smoke.json' : 'correction.json')
  writeFileSync(file, JSON.stringify(report, null, 2))
  const capitalPassed = capitalAudit.every((row) => row.pathFulfills && row.bankFulfills && row.bankShortFails)
  if (!proposition2.passed || !greedy.passed || !exposure.recoveryLinkedPermitsWindows1And3 || !capitalPassed) {
    console.error(JSON.stringify({ proposition2, greedy, exposure, capitalAudit }, null, 2))
    process.exitCode = 1
  }
  console.log(
    JSON.stringify(
      {
        wrote: file,
        proposition2: { checks: proposition2.checks, passed: proposition2.passed },
        greedy: { checks: greedy.checks, passed: greedy.passed, failures: greedy.failureCount },
        exposure,
        capitalPassed,
        imperfectPeaks: Object.fromEntries(Object.entries(imperfect).map(([name, row]) => [name, row.peaks])),
        elapsedMs: report.elapsedMs,
      },
      null,
      2,
    ),
  )
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (invokedDirectly) run()
