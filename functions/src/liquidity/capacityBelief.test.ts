import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  capacityLikelihood,
  defaultBeliefConfig,
  filterCapacityBelief,
  evidenceDay,
  observationsFromEvidence,
  recentEvidenceByDay,
  type CapacityObservation,
  type PathSpec,
} from './capacityBelief'
import type { RouteEvidence } from '../belief/types'

/** Stationary log capacity in a regime is mu + zeta / (1 - rho). */
const paths: PathSpec[] = [
  { id: 'bank-a', groupId: 'bank', mu: Math.log(80), rho: 0.85, sigma: 0.05, zeta: [0, -0.1, -0.24] },
  { id: 'bank-b', groupId: 'bank', mu: Math.log(70), rho: 0.85, sigma: 0.05, zeta: [0, -0.1, -0.22] },
  { id: 'rail', groupId: 'merchant', mu: Math.log(60), rho: 0.8, sigma: 0.06, zeta: [0, -0.03, -0.08] },
]

function config(seed = 7) {
  return { ...defaultBeliefConfig(seed), particleCount: 500 }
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

describe('capacity outcome table', () => {
  it('leaves capacity unchanged when a non-liquidity cause is stated', () => {
    assert.equal(
      capacityLikelihood(
        { kind: 'declined', pathId: 'bank-a', amount: 40, cause: 'non_liquidity', executionCycle: 0, arrivedCycle: 0 },
        10,
        0.1
      ),
      1
    )
  })

  it('counts an unexplained decline only partly', () => {
    const unexplained = capacityLikelihood(
      { kind: 'declined', pathId: 'bank-a', amount: 40, cause: 'unexplained', executionCycle: 0, arrivedCycle: 0 },
      80,
      0.2
    )
    const liquidity = capacityLikelihood(
      { kind: 'declined', pathId: 'bank-a', amount: 40, cause: 'liquidity', executionCycle: 0, arrivedCycle: 0 },
      80,
      0.2
    )
    assert.equal(unexplained, 0.2)
    assert.equal(liquidity, 0)
  })

  it('treats authorisation and a stated partial limit as capacity bounds', () => {
    assert.equal(
      capacityLikelihood(
        { kind: 'authorised', pathId: 'bank-a', amount: 40, executionCycle: 0, arrivedCycle: 0 },
        50,
        0
      ),
      1
    )
    assert.equal(
      capacityLikelihood(
        {
          kind: 'partial',
          pathId: 'bank-a',
          requested: 50,
          filled: 20,
          bankLimitStated: true,
          limitDelta: 5,
          executionCycle: 0,
          arrivedCycle: 0,
        },
        22,
        0
      ),
      1
    )
    assert.equal(
      capacityLikelihood(
        {
          kind: 'partial',
          pathId: 'bank-a',
          requested: 50,
          filled: 20,
          bankLimitStated: false,
          executionCycle: 0,
          arrivedCycle: 0,
        },
        22,
        0
      ),
      1
    )
  })
})

describe('hidden-liquidity belief', () => {
  it('does not lower estimated capacity after a compliance decline', () => {
    const before = filterCapacityBelief(paths, [], 0, config())
    const after = filterCapacityBelief(
      paths,
      [{
        kind: 'declined',
        pathId: 'bank-a',
        amount: 40,
        cause: 'non_liquidity',
        executionCycle: 0,
        arrivedCycle: 0,
      }],
      0,
      config()
    )
    const start = before.paths.find((path) => path.pathId === 'bank-a')!
    const end = after.paths.find((path) => path.pathId === 'bank-a')!
    assert.ok(Math.abs(end.meanCapacity - start.meanCapacity) < 1e-9)
    assert.ok(end.epsilon > start.epsilon)
  })

  it('lets an unexplained decline move capacity less than a stated liquidity decline', () => {
    const prior: CapacityObservation[] = [
      { kind: 'authorised', pathId: 'bank-a', amount: 30, executionCycle: 0, arrivedCycle: 0 },
    ]
    const unexplained = filterCapacityBelief(
      paths,
      [...prior, { kind: 'declined', pathId: 'bank-a', amount: 70, cause: 'unexplained', executionCycle: 0, arrivedCycle: 0 }],
      0,
      config()
    )
    const liquidity = filterCapacityBelief(
      paths,
      [...prior, { kind: 'declined', pathId: 'bank-a', amount: 70, cause: 'liquidity', executionCycle: 0, arrivedCycle: 0 }],
      0,
      config()
    )
    const base = filterCapacityBelief(paths, prior, 0, config())
    const baseMean = base.paths.find((path) => path.pathId === 'bank-a')!.meanCapacity
    const unexplainedMean = unexplained.paths.find((path) => path.pathId === 'bank-a')!.meanCapacity
    const liquidityMean = liquidity.paths.find((path) => path.pathId === 'bank-a')!.meanCapacity
    assert.ok(liquidityMean < unexplainedMean)
    assert.ok(unexplainedMean < baseMean)
  })

  it('updates a late bank message on the send day, then fades it forward', () => {
    const late: CapacityObservation = {
      kind: 'authorised',
      pathId: 'bank-a',
      amount: 90,
      executionCycle: 0,
      arrivedCycle: 3,
    }
    const unseen = filterCapacityBelief(paths, [late], 2, config())
    const arrived = filterCapacityBelief(paths, [late], 3, config())
    const sameDay = filterCapacityBelief(
      paths,
      [{ ...late, arrivedCycle: 3, executionCycle: 3 }],
      3,
      config()
    )
    const unseenMean = unseen.paths.find((path) => path.pathId === 'bank-a')!.meanCapacity
    const prior = filterCapacityBelief(paths, [], 2, config()).paths.find((path) => path.pathId === 'bank-a')!.meanCapacity
    assert.ok(Math.abs(unseenMean - prior) < 1e-9)
    const faded = arrived.paths.find((path) => path.pathId === 'bank-a')!.meanCapacity
    const fresh = sameDay.paths.find((path) => path.pathId === 'bank-a')!.meanCapacity
    assert.ok(faded < fresh)
  })

  it('lets old evidence fade toward the long-run level', () => {
    const observation: CapacityObservation = {
      kind: 'authorised',
      pathId: 'bank-a',
      amount: 120,
      executionCycle: 0,
      arrivedCycle: 0,
    }
    const fresh = filterCapacityBelief(paths, [observation], 0, config())
    const later = filterCapacityBelief(paths, [observation], 12, config())
    const longRun = Math.exp(paths[0].mu)
    const freshGap = Math.abs(fresh.paths[0].meanCapacity - longRun)
    const laterGap = Math.abs(later.paths[0].meanCapacity - longRun)
    assert.ok(fresh.paths[0].meanCapacity > longRun)
    assert.ok(laterGap < freshGap)
  })

  it('lets a sparse path borrow from its group', () => {
    const belief = filterCapacityBelief(
      paths,
      [
        { kind: 'authorised', pathId: 'bank-a', amount: 100, executionCycle: 0, arrivedCycle: 0 },
        { kind: 'authorised', pathId: 'bank-a', amount: 110, executionCycle: 0, arrivedCycle: 0 },
      ],
      0,
      config()
    )
    const observed = belief.paths.find((path) => path.pathId === 'bank-a')!
    const sparse = belief.paths.find((path) => path.pathId === 'bank-b')!
    const other = belief.paths.find((path) => path.pathId === 'rail')!
    assert.equal(sparse.borrowedFromGroup, true)
    assert.ok(Math.abs(sparse.meanCapacity - observed.meanCapacity) < Math.abs(other.meanCapacity - observed.meanCapacity))
  })

  it('moves a sparse path particle tail with its group, paper eq. (2)', () => {
    const prior = filterCapacityBelief(paths, [], 0, config())
    const after = filterCapacityBelief(
      paths,
      [
        { kind: 'authorised', pathId: 'bank-a', amount: 100, executionCycle: 0, arrivedCycle: 0 },
        { kind: 'authorised', pathId: 'bank-a', amount: 110, executionCycle: 0, arrivedCycle: 0 },
      ],
      0,
      config()
    )
    const sparseIndex = paths.findIndex((path) => path.id === 'bank-b')
    const railIndex = paths.findIndex((path) => path.id === 'rail')
    const sparsePrior = prior.particles.reduce((sum, particle) => sum + particle.weight * Math.exp(particle.xi[sparseIndex]), 0)
    const sparseAfter = after.particles.reduce((sum, particle) => sum + particle.weight * Math.exp(particle.xi[sparseIndex]), 0)
    const railPrior = prior.particles.reduce((sum, particle) => sum + particle.weight * Math.exp(particle.xi[railIndex]), 0)
    const railAfter = after.particles.reduce((sum, particle) => sum + particle.weight * Math.exp(particle.xi[railIndex]), 0)
    assert.ok(sparseAfter > sparsePrior)
    assert.ok(Math.abs(railAfter - railPrior) < Math.abs(sparseAfter - sparsePrior))
  })

  it('keeps authorisation and delivery as different events', () => {
    const authorised = filterCapacityBelief(
      paths,
      [{ kind: 'authorised', pathId: 'bank-a', amount: 40, executionCycle: 0, arrivedCycle: 0 }],
      0,
      config()
    )
    const delivered = filterCapacityBelief(
      paths,
      [
        { kind: 'authorised', pathId: 'bank-a', amount: 40, executionCycle: 0, arrivedCycle: 0 },
        { kind: 'delivered', pathId: 'bank-a', amount: 40, executionCycle: 0, arrivedCycle: 0 },
      ],
      0,
      config()
    )
    const failed = filterCapacityBelief(
      paths,
      [
        { kind: 'authorised', pathId: 'bank-a', amount: 40, executionCycle: 0, arrivedCycle: 0 },
        { kind: 'authorised_undelivered', pathId: 'bank-a', amount: 40, executionCycle: 0, arrivedCycle: 0 },
      ],
      0,
      config()
    )
    const authTheta = authorised.paths[0].theta[0]
    assert.ok(delivered.paths[0].theta[0] > authTheta)
    assert.ok(failed.paths[0].theta[0] < authTheta)
    assert.ok(Math.abs(delivered.paths[0].meanCapacity - authorised.paths[0].meanCapacity) < 1e-6)
  })

  it('recovers a known capacity and regime, with a wider interval when evidence is thin', () => {
    const rng = mulberry32(21)
    const xi = paths.map((path) => path.mu)
    const observations: CapacityObservation[] = []
    let truth = Math.exp(xi[0])
    for (let cycle = 0; cycle < 10; cycle++) {
      const regime = cycle < 4 ? 0 : 1
      for (let i = 0; i < paths.length; i++) {
        const path = paths[i]
        xi[i] = path.mu + path.rho * (xi[i] - path.mu) + path.zeta[regime] + path.sigma * 0.15 * (rng() - 0.5)
        const capacity = Math.exp(xi[i])
        if (i === 0) truth = capacity
        observations.push({
          kind: 'authorised',
          pathId: path.id,
          amount: capacity * 0.92,
          executionCycle: cycle,
          arrivedCycle: cycle,
        })
        observations.push({
          kind: 'declined',
          pathId: path.id,
          amount: capacity * 1.08,
          cause: 'liquidity',
          executionCycle: cycle,
          arrivedCycle: cycle,
        })
      }
    }
    const thin = filterCapacityBelief(paths, observations.slice(0, 2), 0, config(3))
    const rich = filterCapacityBelief(paths, observations, 9, config(3))
    const richPath = rich.paths[0]
    assert.ok(Math.abs(richPath.meanCapacity - truth) / truth < 0.35)
    assert.ok(rich.regime[1] > rich.regime[0])
    assert.ok(thin.paths[0].sdCapacity > rich.paths[0].sdCapacity)
    const low = richPath.meanCapacity - 1.96 * richPath.sdCapacity
    const high = richPath.meanCapacity + 1.96 * richPath.sdCapacity
    assert.ok(truth >= low && truth <= high)
  })

  it('indexes production evidence by send day and arrival day', () => {
    const row = {
      kind: 'authorised',
      attemptEligibility: 'eligible_submitted',
      causeClass: 'unknown',
      requestedZar: 8000,
      settledZar: null,
      eventAt: '2026-12-01T10:00:00.000Z',
      ingestedAt: '2026-12-03T10:00:00.000Z',
      issuerAcquirerPairId: 'pair-1',
    } as RouteEvidence
    const [observation] = observationsFromEvidence([row], (item) => item.issuerAcquirerPairId, '2026-12-01')
    assert.equal(observation.executionCycle, 0)
    assert.equal(observation.arrivedCycle, 2)
  })

  it('reads a spoken production date onto the same send day', () => {
    const row = {
      kind: 'authorised',
      attemptEligibility: 'eligible_submitted',
      causeClass: 'unknown',
      requestedZar: 8000,
      settledZar: null,
      eventAt: '3 December 2026',
      ingestedAt: '5 December 2026',
      issuerAcquirerPairId: 'pair-1',
    } as RouteEvidence
    const [observation] = observationsFromEvidence([row], (item) => item.issuerAcquirerPairId, '2026-12-01')
    assert.equal(observation.executionCycle, 2)
    assert.equal(observation.arrivedCycle, 4)
  })

  it('reads a day-first slash date onto the same send day', () => {
    assert.equal(evidenceDay('30/09/2026'), '2026-09-30')
    const row = {
      kind: 'authorised',
      attemptEligibility: 'eligible_submitted',
      causeClass: 'unknown',
      requestedZar: 8000,
      settledZar: null,
      eventAt: '30/09/2026',
      ingestedAt: '2026-10-02T10:00:00.000Z',
      issuerAcquirerPairId: 'pair-1',
    } as RouteEvidence
    const [observation] = observationsFromEvidence([row], (item) => item.issuerAcquirerPairId, '2026-09-01')
    assert.equal(observation.executionCycle, 29)
    assert.equal(observation.arrivedCycle, 31)
  })

  it('reads a stated bank decline reason onto the paper cause split', () => {
    const outage = {
      kind: 'declined',
      attemptEligibility: 'eligible_submitted',
      causeClass: 'unknown',
      requestedZar: 8000,
      settledZar: null,
      eventAt: '2026-12-01T10:00:00.000Z',
      ingestedAt: '2026-12-01T10:00:00.000Z',
      issuerAcquirerPairId: 'pair-1',
      notes: ['POS decline receipt', 'Reason: Payment systems inoperative'],
    } as RouteEvidence
    const limit = {
      ...outage,
      notes: ['POS decline receipt', 'Reason: Card limit exceeded - purchase amount'],
    } as RouteEvidence
    const [outageObservation] = observationsFromEvidence([outage], (item) => item.issuerAcquirerPairId, '2026-12-01')
    const [limitObservation] = observationsFromEvidence([limit], (item) => item.issuerAcquirerPairId, '2026-12-01')
    assert.equal(outageObservation.kind, 'declined')
    assert.equal(limitObservation.kind, 'declined')
    if (outageObservation.kind === 'declined') assert.equal(outageObservation.cause, 'non_liquidity')
    if (limitObservation.kind === 'declined') assert.equal(limitObservation.cause, 'liquidity')
  })

  it('keeps the latest calendar days when spoken dates sort first as strings', () => {
    const rows = [
      { eventAt: '6 November 2026' },
      { eventAt: '2026-12-16T10:00:00.000Z' },
      { eventAt: '30/09/2026' },
      { eventAt: '2026-12-01T10:00:00.000Z' },
    ]
    assert.deepEqual(
      recentEvidenceByDay(rows, 2).map((row) => row.eventAt),
      ['2026-12-01T10:00:00.000Z', '2026-12-16T10:00:00.000Z']
    )
  })
})
