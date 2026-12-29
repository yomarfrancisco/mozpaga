/**
 * Recorded synthetic wide payment for the public sandbox.
 * Scores 22,400 paths, shortlists eight, and hands that list to the existing allocator.
 * Synthetic banks M1–M7 and S1–S8. Not live settlement.
 */

import {
  defaultBeliefConfig,
  filterCapacityBelief,
  regimeAwareDelivery,
  type CapacityObservation,
  type PathSpec,
} from './belief/capacityBelief'
import { allocateObligation, type RouterPath } from './allocation/correlatedRouter'
import { MZ_BANKS, ZA_BANKS, enumeratePotentialPaths } from './allocation/pathUniverse'
import { scoreCandidatePath, shortlistScoredPaths, sortScoredPaths, type ScoredPath } from './allocation/pathShortlist'

const TOTAL = 600_000
const GRID = 50_000
const PROBE = 100_000
const CYCLES = 14

const mz: Record<string, string> = {}
const za: Record<string, string> = {}
MZ_BANKS.forEach((bank, index) => {
  mz[bank.id] = `M${index + 1}`
})
ZA_BANKS.forEach((bank, index) => {
  za[bank.id] = `S${index + 1}`
})

const M_CAP = [620, 560, 500, 440, 380, 320, 260].map((value) => value * 1000)
const S_SHARE = [1, 0.96, 0.92, 0.9, 0.86, 0.8, 0.74, 0.68]
const ROUTES: PathSpec[] = MZ_BANKS.flatMap((from, i) =>
  ZA_BANKS.map((to, j) => ({
    id: `${mz[from.id]}-${za[to.id]}`,
    groupId: mz[from.id],
    mu: Math.log(M_CAP[i] * S_SHARE[j]),
    rho: 0.85,
    sigma: 0.06,
    zeta: [0, -0.1, -0.24] as [number, number, number],
  })),
)

function seeded(text: string): number {
  let x = 2166136261
  for (const char of text) {
    x ^= char.charCodeAt(0)
    x = Math.imul(x, 16777619)
  }
  x ^= x >>> 15
  x = Math.imul(x, 2246822507)
  x ^= x >>> 13
  return (x >>> 0) / 2 ** 32
}

function account(id: string) {
  const tried = 1 + Math.floor(seeded(id + 'n') * 12)
  const done = Math.min(tried, Math.floor((0.7 + 0.35 * seeded(id + 's')) * tried + 0.5))
  return { room: Math.round((60 + 640 * seeded(id + 'l')) / 10) * 10_000, record: (done + 4) / (tried + 5) }
}

const HISTORY: CapacityObservation[] = []
for (const route of ROUTES) {
  for (let cycle = 0; cycle < CYCLES; cycle++) {
    const u = seeded(route.id + cycle)
    if (u > 0.62) continue
    const at = { pathId: route.id, executionCycle: cycle, arrivedCycle: cycle }
    if (u < 0.03) {
      HISTORY.push({
        kind: 'declined',
        amount: Math.round((Math.exp(route.mu) * 1.15) / 10_000) * 10_000,
        cause: 'liquidity',
        ...at,
      })
    } else {
      HISTORY.push({
        kind: 'delivered',
        amount: Math.round((Math.exp(route.mu) * (0.3 + 0.35 * seeded(route.id + cycle + 'a'))) / 10_000) * 10_000,
        ...at,
      })
    }
  }
}

const round4 = (value: number) => Math.round(value * 10000) / 10000

function routeId(path: { mzBankId: string; zaBankId: string }) {
  return `${mz[path.mzBankId]}-${za[path.zaBankId]}`
}

function enumerateSplits(pathCount: number, total: number, grid: number): number[][] {
  const out: number[][] = []
  const current = Array(pathCount).fill(0)
  const walk = (index: number, left: number) => {
    if (index === pathCount - 1) {
      if (left >= -1e-9) {
        current[index] = Math.max(0, left)
        out.push(current.slice())
      }
      return
    }
    for (let amount = 0; amount <= left + 1e-9; amount += grid) {
      current[index] = amount
      walk(index + 1, left - amount)
    }
  }
  if (pathCount === 0) return []
  walk(0, total)
  return out
}

function decide(total: number, observations: CapacityObservation[], cycle: number) {
  const belief = filterCapacityBelief(ROUTES, observations, cycle, { ...defaultBeliefConfig(11), particleCount: 400 })
  const probe = Math.min(PROBE, total)
  const routeChance: Record<string, number> = {}
  for (const route of ROUTES) routeChance[route.id] = regimeAwareDelivery(belief, ROUTES, { [route.id]: probe })

  const scored = sortScoredPaths(
    enumeratePotentialPaths().map((path) => {
      const from = account(path.mzAccountId)
      const to = account(path.zaAccountId)
      const route = routeId(path)
      const scored = scoreCandidatePath({
        path,
        routeChance: routeChance[route],
        room: Math.min(from.room, to.room),
        fromRecord: from.record,
        toRecord: to.record,
        probe,
      })
      return { ...scored, route, mzBankId: mz[path.mzBankId], zaBankId: za[path.zaBankId] }
    }),
  )
  const short = shortlistScoredPaths(scored)
  const specs = short.map((row) => ROUTES.find((route) => route.id === row.route)!)
  const paths: RouterPath[] = short.map((row) => ({
    id: row.route,
    accountId: row.path.mzAccountId,
    currency: 'ZAR',
    capGroup: row.route,
    fee: 0,
  }))
  const caps: Record<string, number> = {}
  const free: Record<string, number> = {}
  short.forEach((row) => {
    caps[row.route] = row.room === 'unknown' ? 0 : row.room
    free[row.path.mzAccountId] = row.room === 'unknown' ? 0 : row.room
  })
  const view = {
    ...belief,
    particles: belief.particles.map((particle) => ({
      ...particle,
      xi: specs.map((route) => particle.xi[ROUTES.indexOf(route)]),
    })),
  }
  const result = allocateObligation({
    obligation: total,
    paths,
    freeByAccount: free,
    caps,
    belief: view,
    pathSpecs: specs,
    grid: GRID,
    rng: () => 0.5,
  })
  return { belief, view, specs, caps, routeChance, scored, short, result, probe }
}

function allocateChosen(decision: ReturnType<typeof decide>, short: ScoredPath[], total: number) {
  const specs = short.map((row) => ROUTES.find((route) => route.id === row.route)!).filter(Boolean)
  const paths: RouterPath[] = short.map((row) => ({
    id: row.route,
    accountId: row.path.mzAccountId,
    currency: 'ZAR',
    capGroup: row.route,
    fee: 0,
  }))
  const caps: Record<string, number> = {}
  const free: Record<string, number> = {}
  short.forEach((row) => {
    caps[row.route] = row.room === 'unknown' ? 0 : row.room
    free[row.path.mzAccountId] = row.room === 'unknown' ? 0 : row.room
  })
  const view = {
    ...decision.belief,
    particles: decision.belief.particles.map((particle) => ({
      ...particle,
      xi: specs.map((route) => particle.xi[ROUTES.indexOf(route)]),
    })),
  }
  return allocateObligation({
    obligation: total,
    paths,
    freeByAccount: free,
    caps,
    belief: view,
    pathSpecs: specs,
    grid: GRID,
    rng: () => 0.5,
  })
}

function topScored(scored: ScoredPath[], limit: number) {
  const out: ScoredPath[] = []
  for (const row of scored) {
    if (out.length === limit) break
    if (row.score === 'unknown' || !(row.score > 0) || row.zaBankId === 'unknown') continue
    if (out.some((item) => item.route === row.route)) continue
    out.push(row)
  }
  return out
}

function randomEligible(scored: ScoredPath[], limit: number, seed: number) {
  const eligible = scored.filter((row) => row.score !== 'unknown' && row.score > 0 && row.zaBankId !== 'unknown')
  const picked: ScoredPath[] = []
  const used = new Set<string>()
  let state = seed >>> 0
  while (picked.length < limit && used.size < eligible.length) {
    state = Math.imul(state ^ (state >>> 15), 2246822507) >>> 0
    const row = eligible[state % eligible.length]
    if (used.has(row.path.id)) continue
    used.add(row.path.id)
    if (picked.some((item) => item.route === row.route)) continue
    picked.push(row)
  }
  return picked
}

export function compareWidePathSelection() {
  const first = decide(TOTAL, HISTORY, CYCLES)
  const declined = first.result.amounts.find((row) => row.pathId === 'M1-S8')
  const landed = first.result.amounts
    .filter((row) => row.pathId !== 'M1-S8')
    .map((row) => ({
      kind: 'delivered' as const,
      pathId: row.pathId,
      amount: row.amount,
      executionCycle: CYCLES,
      arrivedCycle: CYCLES,
    }))
  const remaining = declined?.amount || 150_000
  const heldOut = decide(remaining, [...HISTORY, ...landed, {
    kind: 'declined',
    pathId: 'M1-S8',
    amount: remaining,
    cause: 'liquidity',
    executionCycle: CYCLES,
    arrivedCycle: CYCLES,
  }], CYCLES + 1)

  const policies = [
    { name: 'diversified_shortlist', pick: (decision: ReturnType<typeof decide>) => decision.short },
    { name: 'highest_score', pick: (decision: ReturnType<typeof decide>) => topScored(decision.scored, 8) },
    { name: 'random_eligible', pick: (decision: ReturnType<typeof decide>) => randomEligible(decision.scored, 8, 17) },
    {
      name: 'first_eligible',
      pick: (decision: ReturnType<typeof decide>) =>
        topScored([...decision.scored].sort((a, b) => (a.path.id < b.path.id ? -1 : 1)), 8),
    },
  ] as const

  const score = (decision: ReturnType<typeof decide>, total: number) =>
    policies.map((policy) => {
      const short = policy.pick(decision)
      const result = allocateChosen(decision, short, total)
      const placed = result.amounts.reduce((sum, row) => sum + row.amount, 0)
      return {
        policy: policy.name,
        shortlisted: short.length,
        placed,
        residual: Math.max(0, total - placed),
        deliveryProbability: round4(result.deliveryProbability),
        concentration: new Set(short.map((row) => row.mzBankId)).size,
      }
    })

  return {
    sandbox: true,
    heldOut: true,
    first: score(first, TOTAL),
    afterDecline: score(heldOut, remaining),
    note:
      'Synthetic held-out comparison of path selection only. Soft Actor-Critic is not part of this table. Live desk assignment is a different operational network.',
  }
}

const BANK_MASK: Record<string, string> = {}
MZ_BANKS.forEach((bank, index) => {
  BANK_MASK[bank.id] = `m${index + 1}`
})
ZA_BANKS.forEach((bank, index) => {
  BANK_MASK[bank.id] = `s${index + 1}`
})

function maskAccountId(id: string): string {
  let out = id
  for (const bankId of Object.keys(BANK_MASK).sort((a, b) => b.length - a.length)) {
    out = out.replace(`-${bankId}-`, `-${BANK_MASK[bankId]}-`)
  }
  return out
}

function publicShort(short: ScoredPath[], amounts: Array<{ pathId: string; amount: number }>) {
  return short.map((row) => ({
    route: row.route,
    score: row.score === 'unknown' ? 0 : round4(row.score),
    chance: row.chance === 'unknown' ? 0 : round4(row.chance),
    room: row.room === 'unknown' ? 0 : row.room,
    from: maskAccountId(row.from),
    to: maskAccountId(row.to),
    rail: row.rail,
    amount: amounts.find((item) => item.pathId === row.route)?.amount || 0,
  }))
}

function bankMeans(belief: ReturnType<typeof filterCapacityBelief>) {
  const sums: Record<string, { total: number; count: number }> = {}
  for (const route of ROUTES) {
    const bank = route.id.split('-')[0]
    const chance = regimeAwareDelivery(belief, ROUTES, { [route.id]: PROBE })
    sums[bank] = sums[bank] || { total: 0, count: 0 }
    sums[bank].total += chance
    sums[bank].count += 1
  }
  return Object.fromEntries(Object.entries(sums).map(([bank, row]) => [bank, round4(row.total / row.count)]))
}

function splitSearch(
  decision: ReturnType<typeof decide>,
  total: number,
) {
  const routes = decision.short.map((row) => row.route)
  const rooms = decision.short.map((row) => (row.room === 'unknown' ? 0 : row.room))
  const splits = enumerateSplits(routes.length, total, GRID)
  const feasible = splits.filter((split) => split.every((amount, index) => amount <= rooms[index] + 1e-6))
  const byParts: Array<{ parts: number; p: number; split: Record<string, number> }> = []
  for (let parts = 1; parts <= routes.length; parts++) {
    let bestP = -1
    let bestSplit: Record<string, number> | null = null
    for (const split of feasible) {
      if (split.filter((amount) => amount > 0).length !== parts) continue
      const amounts: Record<string, number> = {}
      routes.forEach((route, index) => {
        if (split[index]) amounts[route] = split[index]
      })
      const chance = regimeAwareDelivery(decision.view, decision.specs, amounts)
      if (chance > bestP) {
        bestP = chance
        bestSplit = amounts
      }
    }
    if (bestSplit) byParts.push({ parts, p: round4(bestP), split: bestSplit })
  }
  return { count: splits.length, ok: feasible.length, byParts }
}

function histogram(scores: number[], bins: number) {
  const max = Math.max(...scores, 0)
  const hist = Array(bins).fill(0)
  for (const score of scores) {
    if (!(score > 0) || !(max > 0)) continue
    hist[Math.min(bins - 1, Math.floor((score / max) * bins))]++
  }
  return hist
}

function summarise(decision: ReturnType<typeof decide>, total: number, withScoreSpread = false) {
  const scores = decision.scored.map((row) => (row.score === 'unknown' ? 0 : row.score))
  const search = splitSearch(decision, total)
  const summary = {
    eligible: scores.filter((score) => score > 0).length,
    scored: scores.length,
    distinct: new Set(scores).size,
    regime: decision.belief.regime.map(round4) as [number, number, number],
    short: publicShort(decision.short, decision.result.amounts),
    p: round4(decision.result.deliveryProbability),
    probe: decision.result.probe
      ? { pathId: decision.result.probe.pathId, amount: decision.result.probe.amount }
      : null,
    banks: bankMeans(decision.belief),
    count: search.count,
    ok: search.ok,
    byParts: search.byParts,
  }
  if (!withScoreSpread) return summary
  return {
    ...summary,
    hist: histogram(scores, 36),
    shortBins: histogram(
      decision.short.map((row) => (row.score === 'unknown' ? 0 : row.score)),
      8,
    ),
    max: round4(Math.max(...scores, 0)),
  }
}

export function buildSandboxWideScenario() {
  const first = decide(TOTAL, HISTORY, CYCLES)
  const declined = first.result.amounts.find((row) => row.pathId === 'M1-S8')
  const landed = first.result.amounts
    .filter((row) => row.pathId !== 'M1-S8')
    .map((row) => ({
      kind: 'delivered' as const,
      pathId: row.pathId,
      amount: row.amount,
      executionCycle: CYCLES,
      arrivedCycle: CYCLES,
    }))
  const decline: CapacityObservation = {
    kind: 'declined',
    pathId: 'M1-S8',
    amount: declined?.amount || 150_000,
    cause: 'liquidity',
    executionCycle: CYCLES,
    arrivedCycle: CYCLES,
  }
  const remaining = declined?.amount || 150_000
  const withoutEvidence = decide(remaining, HISTORY, CYCLES + 1)
  const withEvidence = decide(remaining, [...HISTORY, ...landed, decline], CYCLES + 1)
  return {
    ok: true,
    sandbox: true,
    kind: 'simulated_replay',
    payment: 'SANDBOX-WIDE',
    paymentReference: 'SANDBOX-WIDE',
    liveExecution: false,
    note:
      'Deterministic synthetic wide replay. The live belief filter and allocator ran on synthetic banks M1–M7 and S1–S8. Path scores are ranking heuristics. Chance is the modelled first-attempt delivery probability. Path scoring and the shortlist run in the sandbox. Live payments still use the desk’s eligible bank pairs. This is not live settlement and not a production bank instruction.',
    first: summarise(first, TOTAL, true),
    declined: { pathId: 'M1-S8', amount: remaining },
    sameRouteBefore: round4(regimeAwareDelivery(withoutEvidence.belief, ROUTES, { 'M1-S8': remaining })),
    sameRouteAfter: round4(regimeAwareDelivery(withEvidence.belief, ROUTES, { 'M1-S8': remaining })),
    withoutEvidence: summarise(withoutEvidence, remaining),
    withEvidence: summarise(withEvidence, remaining),
  }
}
