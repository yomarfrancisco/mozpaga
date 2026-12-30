/**
 * Hidden path capacity, shared regime, and censored outcomes.
 * Paper §2.1 and §2.2. Existing count/average route beliefs stay in place;
 * this filter is the capacity estimate the new router reads.
 */

import { causeClassFromEvidence } from './declineCause'
import type { CauseClass, RouteEvidence } from './types'

export const CAPACITY_REGIMES = ['normal', 'tightening', 'freeze'] as const
export type CapacityRegime = (typeof CAPACITY_REGIMES)[number]

export type CapacityCause = 'non_liquidity' | 'liquidity' | 'unexplained'

export type CapacityObservation =
  | {
      kind: 'authorised'
      pathId: string
      amount: number
      executionCycle: number
      arrivedCycle: number
    }
  | {
      kind: 'declined'
      pathId: string
      amount: number
      cause: CapacityCause
      executionCycle: number
      arrivedCycle: number
    }
  | {
      kind: 'partial'
      pathId: string
      requested: number
      filled: number
      bankLimitStated: boolean
      limitDelta?: number
      executionCycle: number
      arrivedCycle: number
    }
  | {
      kind: 'delivered'
      pathId: string
      amount: number
      executionCycle: number
      arrivedCycle: number
      deliveryHours?: number
    }
  | {
      kind: 'authorised_undelivered'
      pathId: string
      amount: number
      executionCycle: number
      arrivedCycle: number
      deliveryHours?: number
    }

export type PathSpec = {
  id: string
  groupId: string
  /** Long-run log capacity. */
  mu: number
  rho: number
  sigma: number
  /** Regime shifts on log capacity: normal, tightening, freeze. */
  zeta: [number, number, number]
}

export type BeliefConfig = {
  particleCount: number
  transition: number[][]
  /** Paper eq. (2): ω_g, path μ around the group mean. */
  groupSd: number
  /** Paper eq. (2): ψ_g, path ζ around the group regime shift. */
  zetaSd: number
  /** Hyperprior sd on the group mean μ̄_g. */
  groupMeanSd: number
  seed: number
  epsilonAlpha: number
  epsilonBeta: number
  thetaAlpha: number
  thetaBeta: number
}

export type PathBelief = {
  pathId: string
  groupId: string
  meanCapacity: number
  sdCapacity: number
  meanLogCapacity: number
  sdLogCapacity: number
  epsilon: number
  theta: [number, number, number]
  evidenceCount: number
  borrowedFromGroup: boolean
}

export type CapacityBelief = {
  asOfCycle: number
  regime: [number, number, number]
  paths: PathBelief[]
  particleCount: number
}

export type CapacityParticle = {
  regime: number
  xi: number[]
  weight: number
  mu?: number[]
}

type Particle = CapacityParticle & {
  mu: number[]
  zeta: Array<[number, number, number]>
  groupMu: number[]
  groupZeta: Array<[number, number, number]>
}

type Beta = { alpha: number; beta: number }

const DEFAULT_TRANSITION = [
  [0.9, 0.08, 0.02],
  [0.18, 0.72, 0.1],
  [0.06, 0.22, 0.72],
]

export function defaultBeliefConfig(seed = 1): BeliefConfig {
  return {
    particleCount: 700,
    transition: DEFAULT_TRANSITION.map((row) => row.slice()),
    groupSd: 0.35,
    zetaSd: 0.04,
    groupMeanSd: 0.18,
    seed,
    epsilonAlpha: 1,
    epsilonBeta: 9,
    thetaAlpha: 8,
    thetaBeta: 2,
  }
}

export function causeFromClass(cause: CauseClass | null | undefined): CapacityCause {
  if (!cause || cause === 'unknown') return 'unexplained'
  if (cause === 'issuer_control_or_liquidity' || cause === 'card_limit') return 'liquidity'
  return 'non_liquidity'
}

const MONTHS: Record<string, string> = {
  january: '01',
  february: '02',
  march: '03',
  april: '04',
  may: '05',
  june: '06',
  july: '07',
  august: '08',
  september: '09',
  october: '10',
  november: '11',
  december: '12',
}

export function evidenceDay(value: string): string | null {
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10)
  const spoken = value.trim().match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/)
  if (spoken) {
    const month = MONTHS[spoken[2].toLowerCase()]
    if (!month) return null
    return `${spoken[3]}-${month}-${spoken[1].padStart(2, '0')}`
  }
  const slash = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (slash) {
    const day = Number(slash[1])
    const month = Number(slash[2])
    if (month < 1 || month > 12 || day < 1 || day > 31) return null
    return `${slash[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return null
  return new Date(parsed).toISOString().slice(0, 10)
}

export function recentEvidenceByDay<T extends { eventAt: string }>(rows: T[], limit: number): T[] {
  return [...rows]
    .sort((a, b) => {
      const dayA = evidenceDay(a.eventAt) || ''
      const dayB = evidenceDay(b.eventAt) || ''
      return dayA.localeCompare(dayB) || a.eventAt.localeCompare(b.eventAt)
    })
    .slice(-Math.max(0, limit))
}

export function cycleIndex(iso: string, originIso: string): number {
  const dayIso = evidenceDay(iso)
  const originDay = evidenceDay(originIso)
  if (!dayIso || !originDay) return 0
  const day = Date.parse(dayIso + 'T00:00:00.000Z')
  const origin = Date.parse(originDay + 'T00:00:00.000Z')
  if (!Number.isFinite(day) || !Number.isFinite(origin)) return 0
  return Math.max(0, Math.round((day - origin) / 86_400_000))
}

export type ObservationUse = 'live' | 'simulation'

/** Map append-only route evidence onto the paper's outcome table. Arrival uses ingestedAt. */
export function observationsFromEvidence(
  evidence: RouteEvidence[],
  pathIdFor: (row: RouteEvidence) => string | null,
  originIso: string,
  use: ObservationUse = 'live'
): CapacityObservation[] {
  const out: CapacityObservation[] = []
  for (const row of evidence) {
    if (row.attemptEligibility !== 'eligible_submitted') continue
    if (row.recordOrigin === 'hand_edit' || row.recordOrigin === 'planned') continue
    if (use === 'live') {
      if (row.trainEligible === false) continue
      if (row.recordOrigin === 'simulation' || row.source === 'simulation') continue
    }
    if (row.matchStatus === 'unmatched' || row.kind === 'mzn_moved') continue
    const pathId = pathIdFor(row)
    if (!pathId) continue
    const executionCycle = cycleIndex(row.eventAt, originIso)
    const arrivedCycle = cycleIndex(row.ingestedAt || row.eventAt, originIso)
    const amount = row.requestedZar
    if (row.kind === 'authorised') {
      out.push({ kind: 'authorised', pathId, amount, executionCycle, arrivedCycle })
    } else if (row.kind === 'declined') {
      out.push({
        kind: 'declined',
        pathId,
        amount,
        cause: causeFromClass(causeClassFromEvidence(row)),
        executionCycle,
        arrivedCycle,
      })
    } else if (row.kind === 'captured' && row.settledZar != null && row.settledZar < row.requestedZar) {
      out.push({
        kind: 'partial',
        pathId,
        requested: row.requestedZar,
        filled: row.settledZar,
        bankLimitStated: false,
        executionCycle,
        arrivedCycle,
      })
    } else if (row.kind === 'zar_available' || row.kind === 'settlement_credited') {
      out.push({
        kind: 'delivered',
        pathId,
        amount: row.settledZar ?? row.requestedZar,
        executionCycle,
        arrivedCycle,
      })
    } else if (row.kind === 'delayed' || row.kind === 'under_review') {
      const authorised = evidence.some(
        (other) =>
          other.economicPaymentId &&
          other.economicPaymentId === row.economicPaymentId &&
          other.kind === 'authorised'
      )
      const delivered = evidence.some(
        (other) =>
          other.economicPaymentId &&
          other.economicPaymentId === row.economicPaymentId &&
          (other.kind === 'zar_available' || other.kind === 'settlement_credited')
      )
      if (authorised && !delivered) {
        out.push({
          kind: 'authorised_undelivered',
          pathId,
          amount,
          executionCycle,
          arrivedCycle,
        })
      }
    }
  }
  return out
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0
  return () => {
    t += 0x6d2b79f5
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r)
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function normal(rng: () => number): number {
  const u = Math.max(1e-12, rng())
  const v = Math.max(1e-12, rng())
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
}

function sampleDiscrete(rng: () => number, probs: number[]): number {
  let draw = rng()
  for (let i = 0; i < probs.length; i++) {
    draw -= probs[i]
    if (draw <= 0) return i
  }
  return probs.length - 1
}

function betaMean(cell: Beta): number {
  return cell.alpha / (cell.alpha + cell.beta)
}

function pathIndex(paths: PathSpec[], pathId: string): number {
  const index = paths.findIndex((path) => path.id === pathId)
  if (index < 0) throw new Error(`Unknown path ${pathId}`)
  return index
}

function capacityOf(particle: Particle, index: number): number {
  return Math.exp(particle.xi[index])
}

/** Paper §2.2 outcome table. Returns the capacity likelihood; non-liquidity declines return 1. */
export function capacityLikelihood(
  observation: CapacityObservation,
  capacity: number,
  epsilon: number
): number {
  if (observation.kind === 'authorised') {
    return capacity >= observation.amount ? 1 - epsilon : 0
  }
  if (observation.kind === 'declined') {
    if (observation.cause === 'non_liquidity') return 1
    if (observation.cause === 'liquidity') return capacity < observation.amount ? 1 : 0
    return epsilon + (1 - epsilon) * (capacity < observation.amount ? 1 : 0)
  }
  if (observation.kind === 'partial') {
    if (observation.bankLimitStated) {
      const delta = observation.limitDelta ?? Math.max(1e-6, observation.filled * 0.01)
      return capacity >= observation.filled && capacity < observation.filled + delta ? 1 : 0
    }
    return capacity >= observation.filled ? 1 : 0
  }
  return 1
}

function groupLayout(paths: PathSpec[]): { ids: string[]; ofPath: number[] } {
  const ids: string[] = []
  const ofPath = paths.map((path) => {
    let index = ids.indexOf(path.groupId)
    if (index < 0) {
      index = ids.length
      ids.push(path.groupId)
    }
    return index
  })
  return { ids, ofPath }
}

function groupPriorMeans(
  paths: PathSpec[],
  ofPath: number[],
  groupCount: number
): { mu: number[]; zeta: Array<[number, number, number]> } {
  const mu = Array.from({ length: groupCount }, () => 0)
  const zeta = Array.from({ length: groupCount }, () => [0, 0, 0] as [number, number, number])
  const counts = Array.from({ length: groupCount }, () => 0)
  paths.forEach((path, index) => {
    const group = ofPath[index]
    mu[group] += path.mu
    zeta[group][0] += path.zeta[0]
    zeta[group][1] += path.zeta[1]
    zeta[group][2] += path.zeta[2]
    counts[group] += 1
  })
  for (let group = 0; group < groupCount; group++) {
    const n = Math.max(1, counts[group])
    mu[group] /= n
    zeta[group] = [zeta[group][0] / n, zeta[group][1] / n, zeta[group][2] / n]
  }
  return { mu, zeta }
}

function cloneZeta(row: [number, number, number]): [number, number, number] {
  return [row[0], row[1], row[2]]
}

function cloneParticle(particle: Particle, weight = particle.weight): Particle {
  return {
    regime: particle.regime,
    xi: particle.xi.slice(),
    mu: particle.mu.slice(),
    zeta: particle.zeta.map(cloneZeta),
    groupMu: particle.groupMu.slice(),
    groupZeta: particle.groupZeta.map(cloneZeta),
    weight,
  }
}

/** Paper eq. (2): draw group means, then path μ and ζ, then ξ. */
function initParticles(paths: PathSpec[], config: BeliefConfig, rng: () => number): Particle[] {
  const particles: Particle[] = []
  const prior = [1 / 3, 1 / 3, 1 / 3]
  const groups = groupLayout(paths)
  const means = groupPriorMeans(paths, groups.ofPath, groups.ids.length)
  for (let i = 0; i < config.particleCount; i++) {
    const regime = sampleDiscrete(rng, prior)
    const groupMu = means.mu.map((value) => value + config.groupMeanSd * normal(rng))
    const groupZeta = means.zeta.map(cloneZeta)
    const mu = paths.map((_, index) => groupMu[groups.ofPath[index]] + config.groupSd * normal(rng))
    const zeta = paths.map((_, index) => {
      const row = groupZeta[groups.ofPath[index]]
      return [
        row[0] + config.zetaSd * normal(rng),
        row[1] + config.zetaSd * normal(rng),
        row[2] + config.zetaSd * normal(rng),
      ] as [number, number, number]
    })
    const xi = paths.map((_, index) => mu[index] + zeta[index][regime])
    particles.push({
      regime,
      xi,
      mu,
      zeta,
      groupMu,
      groupZeta,
      weight: 1 / config.particleCount,
    })
  }
  return particles
}

function predict(particles: Particle[], paths: PathSpec[], config: BeliefConfig, rng: () => number): void {
  for (const particle of particles) {
    particle.regime = sampleDiscrete(rng, config.transition[particle.regime])
    for (let i = 0; i < paths.length; i++) {
      const path = paths[i]
      particle.xi[i] =
        particle.mu[i] +
        path.rho * (particle.xi[i] - particle.mu[i]) +
        particle.zeta[i][particle.regime] +
        path.sigma * normal(rng)
    }
  }
}

function ess(particles: Particle[]): number {
  let sumSq = 0
  for (const particle of particles) sumSq += particle.weight * particle.weight
  return sumSq > 0 ? 1 / sumSq : 0
}

function resample(particles: Particle[], rng: () => number): void {
  const n = particles.length
  const cumulative: number[] = []
  let total = 0
  for (const particle of particles) {
    total += particle.weight
    cumulative.push(total)
  }
  const next: Particle[] = []
  const step = total / n
  let cursor = rng() * step
  let index = 0
  for (let i = 0; i < n; i++) {
    while (index < n - 1 && cumulative[index] < cursor) index += 1
    const chosen = particles[index]
    next.push(cloneParticle(chosen, 1 / n))
    cursor += step
  }
  for (let i = 0; i < n; i++) particles[i] = next[i]
}

function reweight(
  particles: Particle[],
  paths: PathSpec[],
  observation: CapacityObservation,
  epsilon: number
): void {
  if (observation.kind === 'delivered' || observation.kind === 'authorised_undelivered') return
  if (observation.kind === 'declined' && observation.cause === 'non_liquidity') return
  const index = pathIndex(paths, observation.pathId)
  let total = 0
  for (const particle of particles) {
    const likelihood = capacityLikelihood(observation, capacityOf(particle, index), epsilon)
    particle.weight *= likelihood
    total += particle.weight
  }
  if (!(total > 0)) {
    for (const particle of particles) particle.weight = 1 / particles.length
    return
  }
  for (const particle of particles) particle.weight /= total
}

function weightedMean(particles: Particle[], read: (particle: Particle) => number): number {
  let sum = 0
  for (const particle of particles) sum += particle.weight * read(particle)
  return sum
}

function regimePosterior(particles: Particle[]): [number, number, number] {
  const mass: [number, number, number] = [0, 0, 0]
  for (const particle of particles) mass[particle.regime] += particle.weight
  return mass
}

function pathMoments(particles: Particle[], index: number): { meanLog: number; sdLog: number; mean: number; sd: number } {
  const meanLog = weightedMean(particles, (particle) => particle.xi[index])
  const meanSq = weightedMean(particles, (particle) => particle.xi[index] ** 2)
  const sdLog = Math.sqrt(Math.max(0, meanSq - meanLog ** 2))
  const mean = weightedMean(particles, (particle) => Math.exp(particle.xi[index]))
  const second = weightedMean(particles, (particle) => Math.exp(2 * particle.xi[index]))
  const sd = Math.sqrt(Math.max(0, second - mean ** 2))
  return { meanLog, sdLog, mean, sd }
}

/** Weibull-shaped search tail. Allocation still scores candidates with particle tails. */
export function capacityTail(belief: CapacityBelief, pathId: string, amount: number): number {
  const path = belief.paths.find((row) => row.pathId === pathId)
  if (!path) return 0
  const scale = Math.max(1e-6, path.meanCapacity)
  if (!(amount > 0)) return 1
  return Math.exp(-((amount / scale) ** 2))
}

export function tailFromParticles(
  particles: Array<{ regime: number; xi: number[]; weight: number }>,
  pathIndexValue: number,
  amount: number,
  regime: number
): number {
  let mass = 0
  let survive = 0
  for (const particle of particles) {
    if (particle.regime !== regime) continue
    mass += particle.weight
    if (Math.exp(particle.xi[pathIndexValue]) >= amount) survive += particle.weight
  }
  if (!(mass > 0)) return amount <= 0 ? 1 : 0
  return survive / mass
}

type FilterState = {
  particles: Particle[]
  epsilon: Beta[]
  theta: Beta[][]
  evidenceCount: number[]
}

function cloneState(state: FilterState): FilterState {
  return {
    particles: state.particles.map((particle) => cloneParticle(particle)),
    epsilon: state.epsilon.map((cell) => ({ ...cell })),
    theta: state.theta.map((row) => row.map((cell) => ({ ...cell }))),
    evidenceCount: state.evidenceCount.slice(),
  }
}

function applyObservation(
  state: FilterState,
  paths: PathSpec[],
  observation: CapacityObservation,
  rng: () => number
): void {
  const index = pathIndex(paths, observation.pathId)
  state.evidenceCount[index] += 1
  const epsilon = betaMean(state.epsilon[index])

  if (observation.kind === 'declined' && observation.cause === 'non_liquidity') {
    state.epsilon[index].alpha += 1
    return
  }
  if (observation.kind === 'authorised') {
    state.epsilon[index].beta += 1
  }
  if (observation.kind === 'declined' && observation.cause === 'unexplained') {
    const pathCapacity = weightedMean(state.particles, (particle) => capacityOf(particle, index))
    const short = pathCapacity < observation.amount ? 1 : 0
    const liquidityShare = ((1 - epsilon) * short) / Math.max(1e-9, epsilon + (1 - epsilon) * short)
    state.epsilon[index].alpha += 1 - liquidityShare
  }

  if (observation.kind === 'delivered' || observation.kind === 'authorised_undelivered') {
    const regime = regimePosterior(state.particles)
    for (let m = 0; m < 3; m++) {
      if (observation.kind === 'delivered') state.theta[index][m].alpha += regime[m]
      else state.theta[index][m].beta += regime[m]
    }
    return
  }

  reweight(state.particles, paths, observation, epsilon)
  if (ess(state.particles) < state.particles.length / 2) resample(state.particles, rng)
}

function knownObservations(observations: CapacityObservation[], asOfCycle: number): CapacityObservation[] {
  return observations
    .filter((observation) => observation.arrivedCycle <= asOfCycle && observation.executionCycle <= asOfCycle)
    .slice()
    .sort((a, b) => a.executionCycle - b.executionCycle || a.arrivedCycle - b.arrivedCycle)
}

export function filterCapacityBelief(
  paths: PathSpec[],
  observations: CapacityObservation[],
  asOfCycle: number,
  config: BeliefConfig = defaultBeliefConfig()
): CapacityBelief & { particles: CapacityParticle[] } {
  if (!paths.length) throw new Error('Capacity belief needs at least one path')
  const rng = mulberry32(config.seed)
  const state: FilterState = {
    particles: initParticles(paths, config, rng),
    epsilon: paths.map(() => ({ alpha: config.epsilonAlpha, beta: config.epsilonBeta })),
    theta: paths.map(() =>
      [0, 1, 2].map(() => ({ alpha: config.thetaAlpha, beta: config.thetaBeta }))
    ),
    evidenceCount: paths.map(() => 0),
  }

  const known = knownObservations(observations, asOfCycle)
  let cursor = 0
  for (let cycle = 0; cycle <= asOfCycle; cycle++) {
    if (cycle > 0) predict(state.particles, paths, config, rng)
    while (cursor < known.length && known[cursor].executionCycle === cycle) {
      applyObservation(state, paths, known[cursor], rng)
      cursor += 1
    }
  }

  const regime = regimePosterior(state.particles)
  const raw = paths.map((path, index) => {
    const moments = pathMoments(state.particles, index)
    return {
      pathId: path.id,
      groupId: path.groupId,
      meanCapacity: moments.mean,
      sdCapacity: moments.sd,
      meanLogCapacity: moments.meanLog,
      sdLogCapacity: moments.sdLog,
      epsilon: betaMean(state.epsilon[index]),
      theta: state.theta[index].map((cell) => betaMean(cell)) as [number, number, number],
      evidenceCount: state.evidenceCount[index],
      borrowedFromGroup: false,
    }
  })

  const pathsOut = raw.map((path) => {
    if (path.evidenceCount > 0) return path
    const peers = raw.filter((peer) => peer.groupId === path.groupId && peer.evidenceCount > 0)
    if (!peers.length) return path
    const meanCapacity = peers.reduce((sum, peer) => sum + peer.meanCapacity, 0) / peers.length
    const sdCapacity = Math.max(
      path.sdCapacity,
      peers.reduce((sum, peer) => sum + peer.sdCapacity, 0) / peers.length
    )
    return {
      ...path,
      meanCapacity,
      sdCapacity,
      meanLogCapacity: Math.log(Math.max(1e-9, meanCapacity)),
      borrowedFromGroup: true,
    }
  })

  return {
    asOfCycle,
    regime,
    paths: pathsOut,
    particleCount: state.particles.length,
    particles: cloneState(state).particles,
  }
}

export function regimeAwareDelivery(
  belief: CapacityBelief & { particles?: CapacityParticle[] },
  paths: PathSpec[],
  amounts: Record<string, number>
): number {
  let total = 0
  for (let regime = 0; regime < 3; regime++) {
    let product = 1
    for (const path of paths) {
      const amount = amounts[path.id] || 0
      if (!(amount > 0)) continue
      const row = belief.paths.find((item) => item.pathId === path.id)
      if (!row) {
        product = 0
        break
      }
      const index = paths.findIndex((item) => item.id === path.id)
      const tail = belief.particles
        ? tailFromParticles(belief.particles, index, amount, regime)
        : capacityTail(belief, path.id, amount)
      product *= (1 - row.epsilon) * row.theta[regime] * tail
    }
    total += belief.regime[regime] * product
  }
  return total
}
