/**
 * Exact two-clock, two-resource calculations for the Version 5 checkpoint.
 * Research only. Does not run the empirical simulator or open evaluation seeds.
 *
 *   pnpm research:two-clock
 *   pnpm research:two-clock:smoke
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(root, 'research', 'results', 'two-clock')
const figDir = join(root, 'research', 'figures', 'two-clock')
const smoke = process.argv.includes('--smoke')

export type JointAtom = { c: number; r: number; p: number }

export type DependenceLaw = {
  name: string
  atoms: JointAtom[]
  shock: 'independent' | 'common'
}

function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let value = 1
  for (let i = 1; i <= k; i++) value = (value * (n - k + i)) / i
  return value
}

export function meanClock(atoms: JointAtom[], key: 'c' | 'r'): number {
  return atoms.reduce((sum, atom) => sum + atom[key] * atom.p, 0)
}

export function meanMax(atoms: JointAtom[]): number {
  return atoms.reduce((sum, atom) => sum + Math.max(atom.c, atom.r) * atom.p, 0)
}

export function releaseProb(atoms: JointAtom[], key: 'c' | 'r', window = 1): number {
  return atoms.reduce((sum, atom) => sum + (atom[key] <= window ? atom.p : 0), 0)
}

export const alignedLaw: JointAtom[] = [
  { c: 1, r: 1, p: 0.5 },
  { c: 2, r: 2, p: 0.5 },
]

export const crossedLaw: JointAtom[] = [
  { c: 1, r: 2, p: 0.5 },
  { c: 2, r: 1, p: 0.5 },
]

export const independentLaw: JointAtom[] = [
  { c: 1, r: 1, p: 0.25 },
  { c: 1, r: 2, p: 0.25 },
  { c: 2, r: 1, p: 0.25 },
  { c: 2, r: 2, p: 0.25 },
]

export function singleUnitRate(atoms: JointAtom[]): number {
  return 1 / meanMax(atoms)
}

function multinomialProb(n: number, counts: number[], probs: number[]): number {
  let value = 1
  let left = n
  for (let i = 0; i < counts.length; i++) {
    value *= comb(left, counts[i]) * probs[i] ** counts[i]
    left -= counts[i]
  }
  return value
}

function enumerateCounts(n: number, k: number, visit: (counts: number[]) => void) {
  const counts = Array.from({ length: k }, () => 0)
  const walk = (index: number, remaining: number) => {
    if (index === k - 1) {
      counts[index] = remaining
      visit(counts)
      return
    }
    for (let take = 0; take <= remaining; take++) {
      counts[index] = take
      walk(index + 1, remaining - take)
    }
  }
  walk(0, n)
}

export function twoWindowThroughput(n: number, capital: number, exposure: number, law: DependenceLaw): {
  window1: number
  expectedWindow2: number
  expectedTotal: number
  expectedMismatch: number
  expectedCustomerReleases: number
  expectedCapitalReleases: number
} {
  const funded = Math.max(0, Math.min(n, capital, exposure))
  if (funded === 0) {
    return {
      window1: 0,
      expectedWindow2: 0,
      expectedTotal: 0,
      expectedMismatch: 0,
      expectedCustomerReleases: 0,
      expectedCapitalReleases: 0,
    }
  }

  let expectedWindow2 = 0
  let expectedCustomer = 0
  let expectedCapital = 0
  let expectedAbs = 0

  if (law.shock === 'common') {
    for (const atom of law.atoms) {
      const customer = atom.c <= 1 ? funded : 0
      const recovered = atom.r <= 1 ? funded : 0
      const freeC = exposure - funded + customer
      const freeR = capital - funded + recovered
      const window2 = Math.max(0, Math.min(n, freeC, freeR))
      expectedWindow2 += atom.p * window2
      expectedCustomer += atom.p * customer
      expectedCapital += atom.p * recovered
      expectedAbs += atom.p * Math.abs(customer - recovered)
    }
  } else {
    const probs = law.atoms.map((atom) => atom.p)
    enumerateCounts(funded, law.atoms.length, (counts) => {
      const probability = multinomialProb(funded, counts, probs)
      if (probability === 0) return
      let customer = 0
      let recovered = 0
      for (let i = 0; i < law.atoms.length; i++) {
        if (law.atoms[i].c <= 1) customer += counts[i]
        if (law.atoms[i].r <= 1) recovered += counts[i]
      }
      const freeC = exposure - funded + customer
      const freeR = capital - funded + recovered
      const window2 = Math.max(0, Math.min(n, freeC, freeR))
      expectedWindow2 += probability * window2
      expectedCustomer += probability * customer
      expectedCapital += probability * recovered
      expectedAbs += probability * Math.abs(customer - recovered)
    })
  }

  return {
    window1: funded,
    expectedWindow2,
    expectedTotal: funded + expectedWindow2,
    expectedMismatch: expectedAbs,
    expectedCustomerReleases: expectedCustomer,
    expectedCapitalReleases: expectedCapital,
  }
}

export function expectedMinBinomialHalf(n: number): number {
  let total = 0
  for (let k = 0; k <= n; k++) {
    total += Math.min(k, n - k) * comb(n, k) * 0.5 ** n
  }
  return total
}

function scalingTable(maxN: number) {
  const rows = []
  for (const n of [1, 2, 4, 8, 16, 32, 64, 128].filter((value) => value <= maxN)) {
    const aligned = twoWindowThroughput(n, n, n, { name: 'aligned-independent', atoms: alignedLaw, shock: 'independent' })
    const crossed = twoWindowThroughput(n, n, n, { name: 'crossed-independent', atoms: crossedLaw, shock: 'independent' })
    const alignedCommon = twoWindowThroughput(n, n, n, { name: 'aligned-common', atoms: alignedLaw, shock: 'common' })
    const crossedCommon = twoWindowThroughput(n, n, n, { name: 'crossed-common', atoms: crossedLaw, shock: 'common' })
    rows.push({
      n,
      alignedIndependentWindow2: aligned.expectedWindow2,
      crossedIndependentWindow2: crossed.expectedWindow2,
      independentGap: aligned.expectedWindow2 - crossed.expectedWindow2,
      independentRelativeGap: (aligned.expectedWindow2 - crossed.expectedWindow2) / n,
      independentMismatch: crossed.expectedMismatch,
      crossedClosedForm: expectedMinBinomialHalf(n),
      alignedCommonWindow2: alignedCommon.expectedWindow2,
      crossedCommonWindow2: crossedCommon.expectedWindow2,
      commonGap: alignedCommon.expectedWindow2 - crossedCommon.expectedWindow2,
      commonRelativeGap: (alignedCommon.expectedWindow2 - crossedCommon.expectedWindow2) / n,
    })
  }
  return rows
}

function unequalGrid(n: number) {
  const rows = []
  const capitals = smoke ? [n - 1, n, n + 1, 2 * n] : [Math.max(1, n - 2), n, n + 1, n + 2, n + Math.ceil(n / 2), 2 * n]
  const exposures = capitals
  for (const capital of capitals) {
    for (const exposure of exposures) {
      const aligned = twoWindowThroughput(n, capital, exposure, {
        name: 'aligned-independent',
        atoms: alignedLaw,
        shock: 'independent',
      })
      const crossed = twoWindowThroughput(n, capital, exposure, {
        name: 'crossed-independent',
        atoms: crossedLaw,
        shock: 'independent',
      })
      rows.push({
        n,
        capital,
        exposure,
        alignedTotal: aligned.expectedTotal,
        crossedTotal: crossed.expectedTotal,
        dependenceGap: aligned.expectedTotal - crossed.expectedTotal,
        alignedWindow2: aligned.expectedWindow2,
        crossedWindow2: crossed.expectedWindow2,
      })
    }
  }
  return rows
}

function informationExample() {
  const alignedRate = singleUnitRate(alignedLaw)
  const crossedRate = singleUnitRate(crossedLaw)
  const unknownMeanHolding = 0.5 * meanMax(alignedLaw) + 0.5 * meanMax(crossedLaw)
  const marginalRate = 1 / unknownMeanHolding
  const jointRate = alignedRate
  return {
    setup: {
      resources: { capital: 1, exposure: 1 },
      paths: 2,
      assignment: 'One path is aligned and one is crossed, with equal prior probability. Path labels do not reveal the assignment.',
      marginals: 'Both paths have P(C=1)=P(R=1)=1/2.',
      marginalAgent: 'Knows both marginal laws and the prior, not the assignment. Observes no paired outcomes before the ranking decision.',
      jointAgent: 'Knows the assignment, hence both joint laws.',
    },
    alignedHolding: meanMax(alignedLaw),
    crossedHolding: meanMax(crossedLaw),
    alignedRate,
    crossedRate,
    marginalExpectedHolding: unknownMeanHolding,
    marginalRate,
    jointRate,
    incrementalRate: jointRate - marginalRate,
    incrementalRelative: (jointRate - marginalRate) / marginalRate,
    twoWindowN1: {
      joint: twoWindowThroughput(1, 1, 1, { name: 'aligned', atoms: alignedLaw, shock: 'independent' }).expectedTotal,
      marginal: 0.5 * (
        twoWindowThroughput(1, 1, 1, { name: 'aligned', atoms: alignedLaw, shock: 'independent' }).expectedTotal +
        twoWindowThroughput(1, 1, 1, { name: 'crossed', atoms: crossedLaw, shock: 'independent' }).expectedTotal
      ),
    },
  }
}

function slackCapitalZeroValue(n: number) {
  const aligned = twoWindowThroughput(n, 2 * n, n, { name: 'aligned-independent', atoms: alignedLaw, shock: 'independent' })
  const crossed = twoWindowThroughput(n, 2 * n, n, { name: 'crossed-independent', atoms: crossedLaw, shock: 'independent' })
  return {
    n,
    capital: 2 * n,
    exposure: n,
    alignedTotal: aligned.expectedTotal,
    crossedTotal: crossed.expectedTotal,
    dependenceGap: aligned.expectedTotal - crossed.expectedTotal,
    interpretation:
      'Capital is slack after window 1. Window-2 throughput equals customer releases. Identical customer marginals give identical throughput, so joint-clock information has zero value.',
  }
}

function partialCommonShock(n: number, rho: number) {
  const independent = twoWindowThroughput(n, n, n, { name: 'crossed-independent', atoms: crossedLaw, shock: 'independent' })
  const common = twoWindowThroughput(n, n, n, { name: 'crossed-common', atoms: crossedLaw, shock: 'common' })
  const alignedIndependent = twoWindowThroughput(n, n, n, { name: 'aligned-independent', atoms: alignedLaw, shock: 'independent' })
  const alignedCommon = twoWindowThroughput(n, n, n, { name: 'aligned-common', atoms: alignedLaw, shock: 'common' })
  const crossedWindow2 = (1 - rho) * independent.expectedWindow2 + rho * common.expectedWindow2
  const alignedWindow2 = (1 - rho) * alignedIndependent.expectedWindow2 + rho * alignedCommon.expectedWindow2
  return {
    n,
    rho,
    alignedWindow2,
    crossedWindow2,
    gap: alignedWindow2 - crossedWindow2,
    relativeGap: (alignedWindow2 - crossedWindow2) / n,
  }
}

function svgBars(title: string, labels: string[], series: Array<{ name: string; values: number[]; color: string }>, file: string) {
  const width = 720
  const height = 320
  const left = 56
  const bottom = 48
  const top = 36
  const plotW = width - left - 24
  const plotH = height - top - bottom
  const max = Math.max(...series.flatMap((item) => item.values), 1e-9)
  const groupW = plotW / labels.length
  const barW = Math.min(18, (groupW - 8) / series.length)
  const bars = labels
    .map((label, i) => {
      const group = series
        .map((item, j) => {
          const h = (item.values[i] / max) * plotH
          const x = left + i * groupW + 8 + j * barW
          const y = top + plotH - h
          return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${item.color}"/>`
        })
        .join('')
      return `${group}<text x="${(left + i * groupW + groupW / 2).toFixed(1)}" y="${height - 18}" text-anchor="middle" font-size="11">${label}</text>`
    })
    .join('')
  const legend = series
    .map((item, i) => `<rect x="${left + i * 160}" y="12" width="10" height="10" fill="${item.color}"/><text x="${left + 14 + i * 160}" y="21" font-size="11">${item.name}</text>`)
    .join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><text x="${left}" y="16" font-size="14">${title}</text>${legend}${bars}</svg>`
  writeFileSync(join(figDir, file), svg)
}

function run() {
  mkdirSync(outDir, { recursive: true })
  mkdirSync(figDir, { recursive: true })
  const started = Date.now()
  const maxN = smoke ? 16 : 128
  const nUnequal = smoke ? 4 : 8

  const unit = {
    aligned: {
      meanC: meanClock(alignedLaw, 'c'),
      meanR: meanClock(alignedLaw, 'r'),
      meanMax: meanMax(alignedLaw),
      rate: singleUnitRate(alignedLaw),
    },
    crossed: {
      meanC: meanClock(crossedLaw, 'c'),
      meanR: meanClock(crossedLaw, 'r'),
      meanMax: meanMax(crossedLaw),
      rate: singleUnitRate(crossedLaw),
    },
    independent: {
      meanC: meanClock(independentLaw, 'c'),
      meanR: meanClock(independentLaw, 'r'),
      meanMax: meanMax(independentLaw),
      rate: singleUnitRate(independentLaw),
    },
    relativeRateGap: (singleUnitRate(alignedLaw) - singleUnitRate(crossedLaw)) / singleUnitRate(crossedLaw),
  }

  const twoWindowN1 = {
    aligned: twoWindowThroughput(1, 1, 1, { name: 'aligned', atoms: alignedLaw, shock: 'independent' }),
    crossed: twoWindowThroughput(1, 1, 1, { name: 'crossed', atoms: crossedLaw, shock: 'independent' }),
  }
  const twoWindowN8 = {
    alignedIndependent: twoWindowThroughput(8, 8, 8, { name: 'aligned-independent', atoms: alignedLaw, shock: 'independent' }),
    crossedIndependent: twoWindowThroughput(8, 8, 8, { name: 'crossed-independent', atoms: crossedLaw, shock: 'independent' }),
    alignedCommon: twoWindowThroughput(8, 8, 8, { name: 'aligned-common', atoms: alignedLaw, shock: 'common' }),
    crossedCommon: twoWindowThroughput(8, 8, 8, { name: 'crossed-common', atoms: crossedLaw, shock: 'common' }),
  }

  const scaling = scalingTable(maxN)
  const unequal = unequalGrid(nUnequal)
  const information = informationExample()
  const slack = slackCapitalZeroValue(nUnequal)
  const partial = [0, 0.25, 0.5, 0.75, 1].map((rho) => partialCommonShock(smoke ? 16 : 64, rho))

  const identity = {
    minFormulaN8:
      Math.abs(
        twoWindowN8.crossedIndependent.expectedWindow2 -
          0.5 *
            (twoWindowN8.crossedIndependent.expectedCustomerReleases +
              twoWindowN8.crossedIndependent.expectedCapitalReleases -
              twoWindowN8.crossedIndependent.expectedMismatch),
      ) < 1e-12,
    closedFormMatches: scaling.every((row) => Math.abs(row.crossedIndependentWindow2 - row.crossedClosedForm) < 1e-9),
    unitRatesMatch: Math.abs(unit.aligned.rate - 2 / 3) < 1e-12 && Math.abs(unit.crossed.rate - 0.5) < 1e-12,
    relativeGapOneThird: Math.abs(unit.relativeRateGap - 1 / 3) < 1e-12,
    commonShockCrossedWindow2Zero: twoWindowN8.crossedCommon.expectedWindow2 === 0,
    slackGapZero: Math.abs(slack.dependenceGap) < 1e-12,
    informationStrict: information.incrementalRate > 0,
  }

  const report = {
    generatedAt: new Date().toISOString(),
    smoke,
    baselineCommit: '903acf67da05816f093fc32d65af719f963cc0a2',
    unit,
    twoWindowN1,
    twoWindowN8,
    scaling,
    unequal,
    information,
    slackCapitalZeroValue: slack,
    partialCommonShock: partial,
    identity,
    elapsedMs: Date.now() - started,
  }

  const file = join(outDir, smoke ? 'checkpoint-smoke.json' : 'checkpoint.json')
  writeFileSync(file, JSON.stringify(report, null, 2))

  svgBars(
    'Two-window expected second-window throughput',
    scaling.map((row) => String(row.n)),
    [
      { name: 'Aligned independent / n', values: scaling.map((row) => row.alignedIndependentWindow2 / row.n), color: '#193652' },
      { name: 'Crossed independent / n', values: scaling.map((row) => row.crossedIndependentWindow2 / row.n), color: '#7a8aa0' },
      { name: 'Crossed common / n', values: scaling.map((row) => row.crossedCommonWindow2 / row.n), color: '#b85c38' },
    ],
    'scaling-window2.svg',
  )
  svgBars(
    'Relative dependence gap in window 2',
    scaling.map((row) => String(row.n)),
    [
      { name: 'Independent relative gap', values: scaling.map((row) => row.independentRelativeGap), color: '#193652' },
      { name: 'Common-shock relative gap', values: scaling.map((row) => row.commonRelativeGap), color: '#b85c38' },
    ],
    'scaling-relative-gap.svg',
  )
  svgBars(
    'Single-unit settlement rates',
    ['Aligned', 'Independent', 'Crossed', 'Marginal mix', 'Joint choice'],
    [
      {
        name: 'Long-run rate',
        values: [unit.aligned.rate, unit.independent.rate, unit.crossed.rate, information.marginalRate, information.jointRate],
        color: '#193652',
      },
    ],
    'information-rates.svg',
  )

  const passed = Object.values(identity).every(Boolean)
  if (!passed) {
    console.error(JSON.stringify(identity, null, 2))
    process.exitCode = 1
  }
  console.log(
    JSON.stringify(
      {
        wrote: file,
        unitRates: { aligned: unit.aligned.rate, crossed: unit.crossed.rate, relativeGap: unit.relativeRateGap },
        informationGap: information.incrementalRate,
        slackGap: slack.dependenceGap,
        identity,
        elapsedMs: report.elapsedMs,
      },
      null,
      2,
    ),
  )
}

const invokedDirectly = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (invokedDirectly) run()
