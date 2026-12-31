/** Research statistics for bounded reliability and paired comparisons. */

export function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length)
}

export function sd(values: number[]): number {
  const m = mean(values)
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / Math.max(1, values.length - 1))
}

export function pairedInterval(values: number[]): { mean: number; lo: number; hi: number } {
  const m = mean(values)
  const half = 1.96 * (sd(values) / Math.sqrt(Math.max(1, values.length)))
  return { mean: m, lo: m - half, hi: m + half }
}

/** Wilson score interval for a binomial proportion. */
export function wilsonInterval(successes: number, trials: number, z = 1.96): { p: number; lo: number; hi: number } {
  if (!(trials > 0)) return { p: 0, lo: 0, hi: 1 }
  const p = successes / trials
  const z2 = z * z
  const denom = 1 + z2 / trials
  const centre = p + z2 / (2 * trials)
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials)
  return {
    p,
    lo: Math.max(0, (centre - margin) / denom),
    hi: Math.min(1, (centre + margin) / denom),
  }
}

function bootstrapRng(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

export function bootstrapInterval(values: number[], draws = 2000, seed = 17): { mean: number; lo: number; hi: number } {
  const m = mean(values)
  if (!values.length) return { mean: 0, lo: 0, hi: 0 }
  const rand = bootstrapRng(seed)
  const samples: number[] = []
  for (let i = 0; i < draws; i++) {
    let sum = 0
    for (let j = 0; j < values.length; j++) sum += values[Math.floor(rand() * values.length)]!
    samples.push(sum / values.length)
  }
  samples.sort((a, b) => a - b)
  return {
    mean: m,
    lo: samples[Math.floor(0.025 * (samples.length - 1))]!,
    hi: samples[Math.floor(0.975 * (samples.length - 1))]!,
  }
}

/**
 * Aggregate reliability bootstrap.
 * Complete episodes are resampled. Each draw recomputes total numerator / total denominator.
 * This preserves within-episode dependence. It is not a bootstrap of mean episode ratios.
 */
export function aggregateRatioInterval(
  rows: Array<{ numerator: number; denominator: number }>,
  draws = 2000,
  seed = 17
): { mean: number; lo: number; hi: number; zeroFailureSample: boolean } {
  const numerator = rows.reduce((sum, row) => sum + row.numerator, 0)
  const denominator = rows.reduce((sum, row) => sum + row.denominator, 0)
  const point = denominator > 0 ? numerator / denominator : 0
  const zeroFailureSample = rows.length > 0 && rows.every((row) => row.denominator <= 0 || row.numerator + 1e-12 >= row.denominator)
  if (!rows.length) return { mean: 0, lo: 0, hi: 0, zeroFailureSample: false }
  const rand = bootstrapRng(seed)
  const samples: number[] = []
  for (let i = 0; i < draws; i++) {
    let num = 0
    let den = 0
    for (let j = 0; j < rows.length; j++) {
      const row = rows[Math.floor(rand() * rows.length)]!
      num += row.numerator
      den += row.denominator
    }
    samples.push(den > 0 ? num / den : 0)
  }
  samples.sort((a, b) => a - b)
  return {
    mean: point,
    lo: samples[Math.floor(0.025 * (samples.length - 1))]!,
    hi: samples[Math.floor(0.975 * (samples.length - 1))]!,
    zeroFailureSample,
  }
}

export function lowerBound(values: number[]): number {
  return bootstrapInterval(values).lo
}

/** Two one-sided tests for equivalence of paired differences. */
export function pairedEquivalence(diffs: number[], margin: number): {
  mean: number
  lo: number
  hi: number
  equivalent: boolean
  significant: boolean
} {
  const interval = pairedInterval(diffs)
  const significant = interval.lo > 0 || interval.hi < 0
  const equivalent = interval.lo > -margin && interval.hi < margin
  return { ...interval, equivalent, significant }
}

/** Paired Student-t interval. Default uses 39 degrees of freedom for 40 development seeds. */
export function pairedTInterval(values: number[], df = Math.max(1, values.length - 1)): { mean: number; lo: number; hi: number } {
  const m = mean(values)
  const se = sd(values) / Math.sqrt(Math.max(1, values.length))
  const tCrit = studentTCritical(0.975, df)
  return { mean: m, lo: m - tCrit * se, hi: m + tCrit * se }
}

export function pairedBootstrapInterval(values: number[], draws = 2000, seed = 17): { mean: number; lo: number; hi: number } {
  return bootstrapInterval(values, draws, seed)
}

function studentTCritical(p: number, df: number): number {
  // Cornish-Fisher expansion around the normal quantile, adequate for df >= 30.
  const z = 1.959963984540054
  const z2 = z * z
  const z3 = z2 * z
  const z5 = z3 * z2
  return z + (z3 + z) / (4 * df) + (5 * z5 + 16 * z3 + 3 * z) / (96 * df * df)
}

export function formatInterval(interval: { mean: number; lo: number; hi: number }, digits = 2): string {
  return `${interval.mean.toFixed(digits)} [${interval.lo.toFixed(digits)}, ${interval.hi.toFixed(digits)}]`
}

/** One-sided 95% Clopper-Pearson upper bound on a failure probability. */
export function clopperPearsonUpper(failures: number, trials: number, alpha = 0.05): number {
  if (!(trials > 0)) return 1
  if (failures <= 0) return 1 - alpha ** (1 / trials)
  if (failures >= trials) return 1
  let lo = 0
  let hi = 1
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2
    if (binomialCdf(failures, trials, mid) > alpha) lo = mid
    else hi = mid
  }
  return hi
}

export function episodeFailureBound(failedEpisodes: number, episodes: number): {
  rate: number
  upper: number
  ruleOfThree: number
} {
  return {
    rate: episodes > 0 ? failedEpisodes / episodes : 0,
    upper: clopperPearsonUpper(failedEpisodes, episodes),
    ruleOfThree: failedEpisodes === 0 && episodes > 0 ? 3 / episodes : Number.NaN,
  }
}

/** Non-inferiority: treatment is not worse than control by more than margin. */
export function pairedNonInferiority(diffs: number[], margin: number): {
  mean: number
  lo: number
  hi: number
  nonInferior: boolean
} {
  const interval = pairedInterval(diffs)
  return { ...interval, nonInferior: interval.lo > -margin }
}

function binomialCdf(k: number, n: number, p: number): number {
  let sum = 0
  for (let i = 0; i <= k; i++) sum += binomialPmf(i, n, p)
  return Math.min(1, sum)
}

function binomialPmf(k: number, n: number, p: number): number {
  if (p <= 0) return k === 0 ? 1 : 0
  if (p >= 1) return k === n ? 1 : 0
  let log = 0
  for (let i = 1; i <= k; i++) log += Math.log(n - k + i) - Math.log(i)
  return Math.exp(log + k * Math.log(p) + (n - k) * Math.log(1 - p))
}
