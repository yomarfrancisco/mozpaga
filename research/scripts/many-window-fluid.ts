/**
 * Analytical extension of the many-window theory: fluid premium, safety capital,
 * service criteria and R11 equivalences. Research only. Does not run the
 * empirical simulator or open evaluation seeds.
 *
 * Frozen correction baseline: 9c44f9ecd258c673b3628f945fb4f08fc13242b2
 *
 *   pnpm research:theory:extension
 *   pnpm research:theory:extension:smoke
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { solveExact, type LagAtom } from './many-window'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(root, 'research', 'results', 'theory')
const smoke = process.argv.includes('--smoke')

class Frac {
  n: bigint
  d: bigint
  constructor(n: bigint | number, d: bigint | number = 1) {
    let nn = BigInt(n)
    let dd = BigInt(d)
    if (dd === 0n) throw new Error('zero denominator')
    if (dd < 0n) {
      nn = -nn
      dd = -dd
    }
    const g = Frac.gcd(nn < 0n ? -nn : nn, dd)
    this.n = nn / g
    this.d = dd / g
  }
  static gcd(a: bigint, b: bigint): bigint {
    while (b !== 0n) {
      const t = a % b
      a = b
      b = t
    }
    return a
  }
  add(other: Frac): Frac {
    return new Frac(this.n * other.d + other.n * this.d, this.d * other.d)
  }
  sub(other: Frac): Frac {
    return new Frac(this.n * other.d - other.n * this.d, this.d * other.d)
  }
  mul(other: Frac): Frac {
    return new Frac(this.n * other.n, this.d * other.d)
  }
  div(other: Frac): Frac {
    return new Frac(this.n * other.d, this.d * other.n)
  }
  pow(exp: number): Frac {
    let value = new Frac(1)
    for (let i = 0; i < exp; i++) value = value.mul(this)
    return value
  }
  cmp(other: Frac): number {
    const left = this.n * other.d
    const right = other.n * this.d
    return left === right ? 0 : left < right ? -1 : 1
  }
  toNumber(): number {
    return Number(this.n) / Number(this.d)
  }
  toString(): string {
    return this.d === 1n ? String(this.n) : `${this.n}/${this.d}`
  }
}

function binomBig(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n
  let value = 1n
  for (let i = 1; i <= k; i++) value = (value * BigInt(n - k + i)) / BigInt(i)
  return value
}

function binomPmfFrac(m: number, j: number, q: Frac): Frac {
  if (m === 0) return j === 0 ? new Frac(1) : new Frac(0)
  if (j < 0 || j > m) return new Frac(0)
  const slow = new Frac(1).sub(q)
  return new Frac(binomBig(m, j)).mul(q.pow(j)).mul(slow.pow(m - j))
}

function binomCdfNumber(n: number, p: number, m: number): number {
  if (m < 0) return 0
  if (m >= n) return 1
  if (p <= 0) return 1
  if (p >= 1) return m >= n ? 1 : 0
  let term = (1 - p) ** n
  let sum = term
  for (let k = 1; k <= m; k++) {
    term *= ((n - k + 1) / k) * (p / (1 - p))
    sum += term
  }
  return Math.min(1, sum)
}

function binomCdfFrac(n: number, p: Frac, m: number): Frac {
  if (m < 0) return new Frac(0)
  if (m >= n) return new Frac(1)
  let sum = new Frac(0)
  const q = new Frac(1).sub(p)
  for (let k = 0; k <= m; k++) {
    sum = sum.add(new Frac(binomBig(n, k)).mul(p.pow(k)).mul(q.pow(n - k)))
  }
  return sum
}

function lags(q: number): LagAtom[] {
  if (q <= 0) return [{ lag: 2, p: 1 }]
  if (q >= 1) return [{ lag: 1, p: 1 }]
  return [
    { lag: 1, p: q },
    { lag: 2, p: 1 - q },
  ]
}

export function expectedThroughputExactRatio(
  windows: number,
  n: number,
  capital: number,
  qNumerator: number,
  qDenominator: number,
): Frac {
  return expectedThroughputExact(windows, n, capital, new Frac(qNumerator, qDenominator))
}

export function expectedThroughputExact(windows: number, n: number, capital: number, q: Frac): Frac {
  let dist = new Map<number, Frac>([[0, new Frac(1)]])
  let value = new Frac(0)
  for (let t = 1; t <= windows; t++) {
    const next = new Map<number, Frac>()
    for (const [slowPrev, mass] of dist) {
      const liquid = t === 1 ? capital : capital - slowPrev
      const funded = Math.max(0, Math.min(n, liquid))
      value = value.add(mass.mul(new Frac(funded)))
      for (let slow = 0; slow <= funded; slow++) {
        const pSlow = binomPmfFrac(funded, funded - slow, q)
        const key = slow
        next.set(key, (next.get(key) ?? new Frac(0)).add(mass.mul(pSlow)))
      }
    }
    dist = next
  }
  return value
}

export function expectedThroughput(windows: number, n: number, capital: number, q: number): number {
  let dist = new Map<number, number>([[0, 1]])
  let value = 0
  for (let t = 1; t <= windows; t++) {
    const next = new Map<number, number>()
    for (const [slowPrev, mass] of dist) {
      const liquid = t === 1 ? capital : capital - slowPrev
      const funded = Math.max(0, Math.min(n, liquid))
      value += mass * funded
      if (funded === 0) {
        next.set(0, (next.get(0) ?? 0) + mass)
        continue
      }
      for (let fast = 0; fast <= funded; fast++) {
        const slow = funded - fast
        const p = binomPmfNumber(funded, fast, q)
        next.set(slow, (next.get(slow) ?? 0) + mass * p)
      }
    }
    dist = next
  }
  return value
}

function binomPmfNumber(m: number, j: number, q: number): number {
  if (m === 0) return j === 0 ? 1 : 0
  if (q <= 0) return j === 0 ? 1 : 0
  if (q >= 1) return j === m ? 1 : 0
  let value = 1
  for (let i = 1; i <= j; i++) value = (value * (m - j + i)) / i
  return value * q ** j * (1 - q) ** (m - j)
}

export function fluidTrajectory(windows: number, k: number, q: number): number[] {
  const xs: number[] = []
  let prev = 0
  for (let t = 1; t <= windows; t++) {
    const locked = t === 1 ? 0 : (1 - q) * prev
    const funded = Math.min(1, Math.max(0, k - locked))
    xs.push(funded)
    prev = funded
  }
  return xs
}

export function fluidValue(windows: number, k: number, q: number): number {
  return fluidTrajectory(windows, k, q).reduce((sum, value) => sum + value, 0)
}

export function threeWindowFluidClosed(k: number, q: number): number {
  if (k <= 0) return 0
  if (k <= 1) return (2 + q * q) * k
  if (k < 2 - q) return 2 + q * q + (1 + q) * (k - 1)
  return 3
}

export function marginalFluid(windows: number, q: number): number {
  const r = 1 - q
  const s = 2 - q
  let sum = 0
  for (let t = 2; t <= windows; t++) {
    sum += (1 - (-r) ** (t - 1)) / s
  }
  return sum
}

export function fluidValueClosed(windows: number, k: number, q: number): number {
  if (k <= 0) return 0
  if (k >= 2 - q) return windows
  if (k <= 1) {
    const r = 1 - q
    let sum = 0
    for (let t = 1; t <= windows; t++) sum += (1 - (-r) ** t) / (2 - q)
    return k * sum
  }
  const atOne = fluidValueClosed(windows, 1, q)
  return atOne + marginalFluid(windows, q) * (k - 1)
}

export function peakNormalisedPremium(windows: number, qBank: number, qPath: number): number {
  if (windows === 2) return qPath - qBank
  return (qPath - qBank) * marginalFluid(windows, qBank)
}

function erf(x: number): number {
  const sign = x < 0 ? -1 : 1
  const ax = Math.abs(x)
  const t = 1 / (1 + 0.3275911 * ax)
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax)
  return sign * y
}

function phi(z: number): number {
  return 0.5 * (1 + erf(z / Math.SQRT2))
}

export function invPhi(p: number): number {
  if (p <= 0) return Number.NEGATIVE_INFINITY
  if (p >= 1) return Number.POSITIVE_INFINITY
  let lo = -12
  let hi = 12
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2
    if (phi(mid) < p) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export function safetyCoefficient(alpha: number, q: number, windows: number): number {
  if (alpha >= 1) return Number.POSITIVE_INFINITY
  if (q <= 0 || q >= 1) return 0
  const z = invPhi(alpha ** (1 / (windows - 1)))
  return z * Math.sqrt(q * (1 - q))
}

function qFrac(q: number): Frac {
  if (q <= 0) return new Frac(0)
  if (q >= 1) return new Frac(1)
  const text = q.toString()
  if (text.includes('.')) {
    const decimals = text.split('.')[1]?.length ?? 0
    return new Frac(Math.round(q * 10 ** decimals), 10 ** decimals)
  }
  return new Frac(q)
}

export function fullFulfilmentProbabilityExact(windows: number, n: number, capital: number, q: Frac): Frac {
  if (capital < n) return new Frac(0)
  if (q.cmp(new Frac(1)) >= 0) return new Frac(1)
  const cdf = binomCdfFrac(n, new Frac(1).sub(q), capital - n)
  let value = new Frac(1)
  for (let i = 0; i < windows - 1; i++) value = value.mul(cdf)
  return value
}

export function fullFulfilmentProbability(windows: number, n: number, capital: number, q: number): number {
  return fullFulfilmentProbabilityExact(windows, n, capital, qFrac(q)).toNumber()
}

export function exactSafetyCapital(windows: number, n: number, q: number, alpha: number): number {
  if (alpha <= 0) return 0
  if (q >= 1) return n
  if (alpha >= 1) return 2 * n
  const target = qFrac(alpha)
  const law = qFrac(q)
  for (let capital = n; capital <= 2 * n; capital++) {
    if (fullFulfilmentProbabilityExact(windows, n, capital, law).cmp(target) >= 0) return capital
  }
  return 2 * n
}

export function conservativeSafetyCapital(windows: number, n: number, q: number, alpha: number): number {
  if (q >= 1) return n
  if (alpha >= 1) return 2 * n
  const tail = new Frac(1).sub(qFrac(alpha)).div(new Frac(windows - 1))
  const slow = new Frac(1).sub(qFrac(q))
  for (let locked = 0; locked <= n; locked++) {
    const exceed = new Frac(1).sub(binomCdfFrac(n, slow, locked))
    if (exceed.cmp(tail) <= 0) return n + locked
  }
  return 2 * n
}

export function asymptoticSafetyCapital(windows: number, n: number, q: number, alpha: number): number {
  if (alpha >= 1) return q >= 1 ? n : 2 * n
  return n * (2 - q) + safetyCoefficient(alpha, q, windows) * Math.sqrt(n)
}

function premiumCurveExact(windows: number, n: number, qBank: Frac, qPath: Frac, maxK: number) {
  const rows = []
  for (let capital = 0; capital <= maxK; capital++) {
    const bank = expectedThroughputExact(windows, n, capital, qBank)
    const path = expectedThroughputExact(windows, n, capital, qPath)
    rows.push({
      capital,
      bank: bank.toString(),
      path: path.toString(),
      premium: path.sub(bank).toString(),
      bankNumber: bank.toNumber(),
      pathNumber: path.toNumber(),
      premiumNumber: path.sub(bank).toNumber(),
    })
  }
  return rows
}

function peakCapitals(rows: Array<{ capital: number; premiumNumber: number }>): number[] {
  const peak = Math.max(...rows.map((row) => row.premiumNumber))
  return rows.filter((row) => Math.abs(row.premiumNumber - peak) <= 1e-12).map((row) => row.capital)
}

function reproduceCounterexamples() {
  const large = premiumCurveExact(3, 5, new Frac(2, 5), new Frac(7, 10), 10)
  const small = premiumCurveExact(3, 2, new Frac(1, 8), new Frac(1, 4), 4)
  const largeK5 = large[5]
  const largeK6 = large[6]
  const largeK7 = large[7]
  const reviewerLargeK5K6 =
    Math.abs(largeK5.bankNumber - 10.8) < 1e-9 &&
    Math.abs(largeK5.pathNumber - 12.45) < 1e-9 &&
    Math.abs(largeK5.premiumNumber - 1.65) < 1e-9 &&
    Math.abs(largeK6.bankNumber - 12.0944200704) < 5e-10 &&
    Math.abs(largeK6.pathNumber - 13.8084827946) < 5e-10 &&
    Math.abs(largeK6.premiumNumber - 1.7140627242) < 5e-10
  const reviewerLargeK7Typo = Math.abs(largeK7.premiumNumber - 1.3371070264) < 5e-10
  const independentK7 = Math.abs(largeK7.premiumNumber - 1.3371270264) < 5e-10
  const reviewerSmall =
    Math.abs(small[2].premiumNumber - 0.09375) < 1e-15 &&
    Math.abs(small[3].premiumNumber - 0.136474609375) < 1e-15 &&
    Math.abs(small[4].premiumNumber - 0) < 1e-15
  return {
    large: {
      windows: 3,
      n: 5,
      qBank: '2/5',
      qPath: '7/10',
      rows: large,
      peaks: peakCapitals(large),
      reviewerMatchedK5K6: reviewerLargeK5K6,
      reviewerK7Figure: 1.3371070264,
      independentK7Premium: largeK7.premiumNumber,
      independentK7Matched: independentK7,
      reviewerK7Differs: !reviewerLargeK7Typo,
      peakAboveWindowDemand: peakCapitals(large).some((capital) => capital > 5),
    },
    small: {
      windows: 3,
      n: 2,
      qBank: '1/8',
      qPath: '1/4',
      rows: small,
      peaks: peakCapitals(small),
      reviewerMatched: reviewerSmall,
      peakAboveWindowDemand: peakCapitals(small).some((capital) => capital > 2),
    },
  }
}

function reconcileUnsupportedPair() {
  const specs = [
    { windows: 3, n: 3 },
    { windows: 4, n: 2 },
    { windows: 5, n: 2 },
    { windows: 4, n: 3 },
    { windows: 3, n: 5 },
  ]
  return specs.map((spec) => {
    const rows = premiumCurveExact(spec.windows, spec.n, new Frac(45, 100), new Frac(55, 100), 2 * spec.n)
    return {
      ...spec,
      qBank: 0.45,
      qPath: 0.55,
      peaks: peakCapitals(rows),
      peakAtWindowDemand: peakCapitals(rows).length === 1 && peakCapitals(rows)[0] === spec.n,
      presentInCorrectionJson: false,
      presentInCommittedSolver: false,
    }
  })
}

function solverAgreement() {
  const failures: string[] = []
  let checks = 0
  const ns = smoke ? [2] : [2, 3, 5]
  for (const n of ns) {
    for (const q of [0, 0.4, 0.7, 1]) {
      for (let capital = 0; capital <= 2 * n; capital++) {
        checks += 1
        const shortcut = expectedThroughput(3, n, capital, q)
        const solved = solveExact({
          windows: 3,
          demand: [n, n, n],
          capital,
          bankCap: 1_000_000,
          exposureCap: 1_000_000,
          exposureRule: 'none',
          lags: lags(q),
        }).value
        if (Math.abs(shortcut - solved) > 1e-8) {
          failures.push(`shortcut mismatch n=${n} K=${capital} q=${q}: ${shortcut} vs ${solved}`)
        }
      }
    }
  }
  return { checks, failures, passed: failures.length === 0 }
}

function fluidClosedFormCheck() {
  const failures: string[] = []
  for (const q of [0, 0.25, 0.4, 0.7, 1]) {
    for (const k of [0, 0.4, 1, 1.2, 1.3, 1.6, 2]) {
      const closed = threeWindowFluidClosed(k, q)
      const recursion = fluidValue(3, k, q)
      const general = fluidValueClosed(3, k, q)
      if (Math.abs(closed - recursion) > 1e-12 || Math.abs(general - recursion) > 1e-12) {
        failures.push(`T=3 closed form mismatch k=${k} q=${q}`)
      }
    }
  }
  for (const windows of [2, 3, 4, 5, 8]) {
    for (const q of [0, 0.3, 0.6, 0.9]) {
      for (const k of [0.5, 1, 1.1, 1.5, 2]) {
        if (Math.abs(fluidValue(windows, k, q) - fluidValueClosed(windows, k, q)) > 1e-10) {
          failures.push(`general closed form mismatch T=${windows} k=${k} q=${q}`)
        }
      }
    }
  }
  const peak = peakNormalisedPremium(3, 0.4, 0.7)
  return {
    failures,
    passed: failures.length === 0,
    threeWindowPeakPremium: peak,
    reviewerPeakPremium: (0.7 - 0.4) * (1 + 0.4),
    peakPremiumMatched: Math.abs(peak - 0.42) < 1e-12,
  }
}

function finiteVersusFluid() {
  const sizes = smoke ? [4, 8] : [4, 8, 12, 20, 40]
  const rows = []
  for (const n of sizes) {
    const qBank = 0.4
    const qPath = 0.7
    const maxK = 2 * n
    let bestK = 0
    let bestPrem = -Infinity
    const curve = []
    for (let capital = 0; capital <= maxK; capital++) {
      const bank = expectedThroughput(3, n, capital, qBank)
      const path = expectedThroughput(3, n, capital, qPath)
      const premium = path - bank
      curve.push({ capital, bank, path, premium, bankOverN: bank / n, pathOverN: path / n, premiumOverN: premium / n })
      if (premium > bestPrem + 1e-12) {
        bestPrem = premium
        bestK = capital
      }
    }
    const fluidPeakK = 2 - qPath
    rows.push({
      n,
      finitePeakCapital: bestK,
      finitePeakOverN: bestK / n,
      finitePeakPremiumOverN: bestPrem / n,
      fluidPeakK,
      fluidPeakCapital: fluidPeakK * n,
      fluidMaxPremium: peakNormalisedPremium(3, qBank, qPath),
      absPeakLocationError: Math.abs(bestK / n - fluidPeakK),
      absPremiumError: Math.abs(bestPrem / n - peakNormalisedPremium(3, qBank, qPath)),
      atWindowDemand: curve[n],
      atFluidPeakRounded: curve[Math.min(maxK, Math.round(fluidPeakK * n))],
    })
  }
  return rows
}

function horizonScan() {
  const pairs = [
    { qBank: 0.4, qPath: 0.7 },
    { qBank: 0.2, qPath: 0.8 },
    { qBank: 0.1, qPath: 0.4 },
    { qBank: 0, qPath: 0.5 },
    { qBank: 0.5, qPath: 1 },
  ]
  const horizons = smoke ? [2, 3, 4] : [2, 3, 4, 5, 8, 12]
  return pairs.flatMap((pair) =>
    horizons.map((windows) => {
      const grid = []
      let bestK = 0
      let bestPrem = -Infinity
      const ks: number[] = []
      for (let i = 0; i <= 200; i++) {
        const k = (2 * i) / 200
        const prem = fluidValue(windows, k, pair.qPath) - fluidValue(windows, k, pair.qBank)
        grid.push({ k, prem })
        if (prem > bestPrem + 1e-12) {
          bestPrem = prem
          bestK = k
          ks.length = 0
          ks.push(k)
        } else if (Math.abs(prem - bestPrem) <= 1e-12) {
          ks.push(k)
        }
      }
      const predictedPeak = pair.qPath >= 1 ? 1 : 2 - pair.qPath
      return {
        windows,
        ...pair,
        fluidPeakLocations: ks,
        fluidPeakPremium: bestPrem,
        predictedPeak,
        uniquePeak: ks.length === 1,
        peakAtPredicted: ks.some((k) => Math.abs(k - predictedPeak) <= 0.01 + 1e-12),
        twoWindowInterval:
          windows === 2
            ? ks[0] >= 1 - 1e-12 && ks[ks.length - 1] <= predictedPeak + 1e-12 && ks.length > 1
            : null,
        formulaPremium: peakNormalisedPremium(windows, pair.qBank, pair.qPath),
      }
    }),
  )
}

function marginalMonotonicity() {
  const rows = []
  for (let windows = 2; windows <= 20; windows++) {
    let previous = marginalFluid(windows, 0)
    let decreases = 0
    for (let i = 1; i <= 100; i++) {
      const q = i / 100
      const value = marginalFluid(windows, q)
      if (value + 1e-12 < previous) decreases += 1
      previous = value
    }
    rows.push({
      windows,
      mAt0: marginalFluid(windows, 0),
      mAt1: marginalFluid(windows, 1),
      decreases,
      strictlyIncreasingOnGrid: windows === 2 ? decreases === 0 && Math.abs(marginalFluid(2, 0) - 1) < 1e-12 : decreases === 0,
    })
  }
  return rows
}

function safetyTables() {
  const alphas = [0.9, 0.95, 0.99, 0.999, 1]
  const ns = smoke ? [10] : [10, 20, 50, 100]
  const qs = smoke ? [0.4, 0.7] : [0, 0.2, 0.4, 0.5, 0.7, 0.8, 1]
  const horizons = smoke ? [3] : [2, 3, 5, 8]
  const rows = []
  for (const windows of horizons) {
    for (const n of ns) {
      for (const q of qs) {
        for (const alpha of alphas) {
          const exact = exactSafetyCapital(windows, n, q, alpha)
          const asymptotic = asymptoticSafetyCapital(windows, n, q, alpha)
          const conservative = conservativeSafetyCapital(windows, n, q, alpha)
          rows.push({
            windows,
            n,
            q,
            alpha,
            exact,
            asymptotic,
            conservative,
            fluid: n * (2 - q),
            exactMinusFluid: exact - n * (2 - q),
            conservativeAtLeastExact: conservative + 1e-12 >= exact,
          })
        }
      }
    }
  }
  const comparisons = []
  for (const windows of horizons) {
    for (const n of ns) {
      for (const alpha of alphas) {
        const bank = exactSafetyCapital(windows, n, 0.4, alpha)
        const path = exactSafetyCapital(windows, n, 0.7, alpha)
        comparisons.push({
          windows,
          n,
          alpha,
          bank,
          path,
          saving: bank - path,
          firstOrderSaving: n * 0.3,
          bankSafetyTerm: bank - n * 1.6,
          pathSafetyTerm: path - n * 1.3,
        })
      }
    }
  }
  return { rows, comparisons }
}

function representationCheck() {
  const failures: string[] = []
  let checks = 0
  const ns = smoke ? [3] : [2, 3, 4]
  for (const windows of [2, 3, 4]) {
    for (const n of ns) {
      for (const q of [0, 0.4, 0.7, 1]) {
        for (let capital = 0; capital <= 2 * n; capital++) {
          checks += 1
          const formula = fullFulfilmentProbability(windows, n, capital, q)
          const enumerated = enumerateFullProbability(windows, n, capital, q)
          if (Math.abs(formula - enumerated) > 1e-9) {
            failures.push(`representation mismatch T=${windows} n=${n} K=${capital} q=${q}: ${formula} vs ${enumerated}`)
          }
        }
      }
    }
  }
  return { checks, failures, passed: failures.length === 0 }
}

function enumerateFullProbability(windows: number, n: number, capital: number, q: number): number {
  let dist = new Map<string, number>([['0|1', 1]])
  for (let t = 1; t <= windows; t++) {
    const next = new Map<string, number>()
    for (const [key, mass] of dist) {
      const [slowPrevRaw, aliveRaw] = key.split('|')
      const slowPrev = Number(slowPrevRaw)
      const alive = aliveRaw === '1'
      const liquid = t === 1 ? capital : capital - slowPrev
      const funded = Math.max(0, Math.min(n, liquid))
      const stillAlive = alive && funded === n
      if (funded === 0) {
        const nextKey = `0|${stillAlive ? 1 : 0}`
        next.set(nextKey, (next.get(nextKey) ?? 0) + mass)
        continue
      }
      for (let fast = 0; fast <= funded; fast++) {
        const slow = funded - fast
        const p = binomPmfNumber(funded, fast, q)
        const nextKey = `${slow}|${stillAlive ? 1 : 0}`
        next.set(nextKey, (next.get(nextKey) ?? 0) + mass * p)
      }
    }
    dist = next
  }
  let success = 0
  for (const [key, mass] of dist) {
    if (key.endsWith('|1')) success += mass
  }
  return success
}

function serviceCriteria() {
  const windows = 3
  const n = smoke ? 8 : 12
  const qBank = 0.4
  const qPath = 0.7
  const total = windows * n
  const expectedBank = []
  const expectedPath = []
  for (let capital = 0; capital <= 2 * n; capital++) {
    expectedBank.push(expectedThroughput(windows, n, capital, qBank))
    expectedPath.push(expectedThroughput(windows, n, capital, qPath))
  }
  const firstCapital = (values: number[], target: number) => {
    for (let capital = 0; capital < values.length; capital++) {
      if (values[capital] + 1e-12 >= target) return capital
    }
    return null
  }
  const deltas = [0.1, 0.05, 0.01]
  return {
    windows,
    n,
    sureFulfilment: {
      bank: exactSafetyCapital(windows, n, qBank, 1),
      path: exactSafetyCapital(windows, n, qPath, 1),
      equivalent: 0,
    },
    probabilityTargets: [0.9, 0.95, 0.99, 0.999].map((alpha) => ({
      alpha,
      bank: exactSafetyCapital(windows, n, qBank, alpha),
      path: exactSafetyCapital(windows, n, qPath, alpha),
      equivalent:
        exactSafetyCapital(windows, n, qBank, alpha) - exactSafetyCapital(windows, n, qPath, alpha),
    })),
    expectedThroughputTargets: deltas.map((delta) => {
      const target = (1 - delta) * total
      const bank = firstCapital(expectedBank, target)
      const path = firstCapital(expectedPath, target)
      return {
        delta,
        target,
        bank,
        path,
        equivalent: bank === null || path === null ? null : bank - path,
      }
    }),
    conditionalReliability: {
      note: 'Under sufficient slack and accept-or-refuse funding, every accepted invoice is paid on time, so conditional reliability equals 1 at every capital stock.',
      value: 1,
    },
  }
}

function orderOfLimits() {
  const q = 0.4
  const windows = 3
  const alphas = smoke ? [0.9, 0.99] : [0.9, 0.99, 0.999, 0.9999]
  const ns = smoke ? [20, 40] : [20, 50, 100, 200]
  const fixedAlphaThenN = alphas.map((alpha) => ({
    alpha,
    ratios: ns.map((n) => ({
      n,
      capital: exactSafetyCapital(windows, n, q, alpha),
      ratio: exactSafetyCapital(windows, n, q, alpha) / n,
      fluid: 2 - q,
    })),
  }))
  const sureThenN = ns.map((n) => ({
    n,
    capital: exactSafetyCapital(windows, n, q, 1),
    ratio: exactSafetyCapital(windows, n, q, 1) / n,
  }))
  return {
    q,
    windows,
    fixedAlphaThenScale: fixedAlphaThenN,
    sureFulfilmentThenScale: sureThenN,
    interpretation:
      'For every fixed alpha<1, K_alpha(n,q)/n tends to 2-q. For sure fulfilment and q<1, K_1(n,q)/n=2 for every n. The limits n->infinity and alpha->1 do not commute.',
  }
}

function r11Equivalence() {
  const failures: string[] = []
  let recoveryChecks = 0
  let paymentChecks = 0
  const configs = smoke
    ? [{ windows: 3, demand: [2, 2, 2], lags: lags(0.5) }]
    : [
        { windows: 3, demand: [1, 1, 1], lags: [{ lag: 2, p: 1 }] },
        { windows: 3, demand: [2, 2, 2], lags: lags(0.5) },
        { windows: 4, demand: [2, 1, 2, 1], lags: lags(0.4) },
        { windows: 3, demand: [3, 0, 2], lags: lags(0.7) },
      ]
  for (const config of configs) {
    for (let capital = 0; capital <= 4; capital++) {
      for (let exposure = 0; exposure <= 4; exposure++) {
        recoveryChecks += 1
        const recovery = solveExact({
          windows: config.windows,
          demand: config.demand,
          capital,
          bankCap: 1_000_000,
          exposureCap: exposure,
          exposureRule: 'recovery',
          lags: config.lags,
        }).value
        const effective = solveExact({
          windows: config.windows,
          demand: config.demand,
          capital: Math.min(capital, exposure),
          bankCap: 1_000_000,
          exposureCap: 1_000_000,
          exposureRule: 'none',
          lags: config.lags,
        }).value
        if (Math.abs(recovery - effective) > 1e-9) {
          failures.push(
            `recovery mismatch demand=${config.demand.join(',')} K=${capital} H=${exposure}: ${recovery} vs ${effective}`,
          )
        }
        paymentChecks += 1
        const payment = solveExact({
          windows: config.windows,
          demand: config.demand,
          capital,
          bankCap: 1_000_000,
          exposureCap: exposure,
          exposureRule: 'payment',
          lags: config.lags,
        }).value
        const cappedDemand = solveExact({
          windows: config.windows,
          demand: config.demand.map((value) => Math.min(value, exposure)),
          capital,
          bankCap: 1_000_000,
          exposureCap: 1_000_000,
          exposureRule: 'none',
          lags: config.lags,
        }).value
        if (Math.abs(payment - cappedDemand) > 1e-9) {
          failures.push(
            `payment mismatch demand=${config.demand.join(',')} K=${capital} H=${exposure}: ${payment} vs ${cappedDemand}`,
          )
        }
      }
    }
  }
  return {
    recoveryChecks,
    paymentChecks,
    failures: failures.slice(0, 20),
    failureCount: failures.length,
    passed: failures.length === 0,
  }
}

function twoWindowFinitePremium() {
  const n = smoke ? 6 : 10
  const rows = []
  for (let capital = 0; capital <= 2 * n; capital++) {
    const bank = expectedThroughput(2, n, capital, 0.4)
    const path = expectedThroughput(2, n, capital, 0.7)
    rows.push({ capital, bank, path, premium: path - bank })
  }
  return {
    windows: 2,
    n,
    qBank: 0.4,
    qPath: 0.7,
    rows,
    peaks: peakCapitals(rows.map((row) => ({ capital: row.capital, premiumNumber: row.premium }))),
    fluidMaximumInterval: [1, 1.3],
    note: 'Finite two-window premiums peak at window demand and then decline. The fluid maximum is the interval [1, 2-q_path].',
  }
}

function extraFinitePeaks() {
  const n = smoke ? 6 : 12
  const pairs = [
    { qBank: 0.1, qPath: 0.4 },
    { qBank: 0.2, qPath: 0.8 },
    { qBank: 0, qPath: 0.5 },
    { qBank: 0.5, qPath: 1 },
    { qBank: 0.4, qPath: 0.7 },
  ]
  return pairs.map((pair) => {
    let best = -Infinity
    let bestK = 0
    for (let capital = 0; capital <= 2 * n; capital++) {
      const premium = expectedThroughput(3, n, capital, pair.qPath) - expectedThroughput(3, n, capital, pair.qBank)
      if (premium > best + 1e-12) {
        best = premium
        bestK = capital
      }
    }
    const fluidK = pair.qPath >= 1 ? 1 : 2 - pair.qPath
    return {
      windows: 3,
      n,
      ...pair,
      finitePeakCapital: bestK,
      finitePeakPremium: best,
      fluidPeakCapital: fluidK * n,
    }
  })
}

function boundaryCases() {
  return {
    perfectPathPeakAtWindowDemand: {
      windows: 3,
      n: 8,
      qBank: 0.4,
      qPath: 1,
      peaks: peakCapitals(
        Array.from({ length: 17 }, (_, capital) => {
          const bank = expectedThroughput(3, 8, capital, 0.4)
          const path = expectedThroughput(3, 8, capital, 1)
          return { capital, premiumNumber: path - bank }
        }),
      ),
    },
    zeroRecovery: {
      q: 0,
      fluidSaturation: 2,
      sureCapitalForN5: exactSafetyCapital(3, 5, 0, 1),
      throughputK5: expectedThroughput(3, 5, 5, 0),
      throughputK10: expectedThroughput(3, 5, 10, 0),
    },
    unitRecovery: {
      q: 1,
      fluidSaturation: 1,
      sureCapitalForN5: exactSafetyCapital(3, 5, 1, 1),
      throughputK5: expectedThroughput(3, 5, 5, 1),
    },
  }
}

function run() {
  mkdirSync(outDir, { recursive: true })
  const started = Date.now()
  const counterexamples = reproduceCounterexamples()
  const unsupportedPair = reconcileUnsupportedPair()
  const agreement = solverAgreement()
  const closed = fluidClosedFormCheck()
  const finiteFluid = finiteVersusFluid()
  const horizons = horizonScan()
  const marginal = marginalMonotonicity()
  const safety = safetyTables()
  const representation = representationCheck()
  const criteria = serviceCriteria()
  const limits = orderOfLimits()
  const r11 = r11Equivalence()
  const boundaries = boundaryCases()
  const twoWindowFinite = twoWindowFinitePremium()
  const extraPeaks = extraFinitePeaks()

  const r10Rejected =
    counterexamples.large.reviewerMatchedK5K6 &&
    counterexamples.large.independentK7Matched &&
    counterexamples.small.reviewerMatched &&
    counterexamples.large.peakAboveWindowDemand &&
    counterexamples.small.peakAboveWindowDemand

  const report = {
    generatedAt: new Date().toISOString(),
    smoke,
    baselineCommit: '9c44f9ecd258c673b3628f945fb4f08fc13242b2',
    r10: {
      rejected: r10Rejected,
      counterexamples,
      unsupportedPair045055: unsupportedPair,
      committedGridNote:
        'correction.json uses only qBank=0.4 and qPath=0.7. The pair 0.45/0.55 is absent from the committed solver and from correction.json. On the committed small-n grids the 0.4/0.7 premium can still peak at K=n; that finite-n accident does not restore R10.',
    },
    solverAgreement: agreement,
    fluidClosedForm: closed,
    finiteVersusFluid: finiteFluid,
    horizonScan: horizons,
    marginalMonotonicity: marginal,
    safetyCapital: safety,
    fullFulfilmentRepresentation: representation,
    serviceCriteria: criteria,
    orderOfLimits: limits,
    r11,
    boundaries,
    twoWindowFinite,
    extraFinitePeaks: extraPeaks,
    elapsedMs: Date.now() - started,
  }

  const file = join(outDir, smoke ? 'extension-smoke.json' : 'extension.json')
  writeFileSync(file, JSON.stringify(report, null, 2))
  const passed =
    r10Rejected &&
    agreement.passed &&
    closed.passed &&
    representation.passed &&
    r11.passed &&
    safety.rows.every((row) => row.conservativeAtLeastExact)
  if (!passed) {
    console.error(
      JSON.stringify(
        {
          r10Rejected,
          agreement,
          closed,
          representation,
          r11,
        },
        null,
        2,
      ),
    )
    process.exitCode = 1
  }
  console.log(
    JSON.stringify(
      {
        wrote: file,
        r10Rejected,
        largePeaks: counterexamples.large.peaks,
        smallPeaks: counterexamples.small.peaks,
        agreement: agreement.passed,
        closed: closed.passed,
        representation: representation.passed,
        r11: r11.passed,
        elapsedMs: report.elapsedMs,
      },
      null,
      2,
    ),
  )
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (invokedDirectly) run()
