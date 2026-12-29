import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildRouteEvidence } from './belief/evidence'
import type { NewRouteEvidenceInput, RouteEvidence } from './belief/types'
import { liveEngineEnabled, runLiveDeskEngine, sharedResourceCaps } from './liveEngine'
import { defaultBeliefConfig, filterCapacityBelief } from './belief/capacityBelief'
import { PATH_UNIVERSE_SIZE, SCORED_PATH_FLOOR, livePathAt, scoreLivePath } from './allocation/pathUniverse'
import { LIVE_SAC_WEIGHTS } from './control/sacLiveWeights'
import { CONTROLLER_SWITCH } from './control/shadowLog'
import { safeParallelEvaluation } from './allocation/parallelEvaluation'

function row(partial: Partial<NewRouteEvidenceInput> & Pick<NewRouteEvidenceInput, 'kind' | 'eventAt'>): RouteEvidence {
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
    testRunId: 'live-1',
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

const baseline = JSON.parse(
  readFileSync(join(__dirname, 'fixtures/liveAssignmentBaseline.json'), 'utf8'),
) as {
  capturedFrom: string
  scenarios: Record<
    string,
    {
      assignments: Array<{ cardId: number; machineId: number; amount: number }>
      deployedAmount: number
      amounts: Array<{ pathId: string; amount: number }>
      reserveZar: number
      replenishZar: number
      deliveryProbability: number
    }
  >
}

function allPairs() {
  const pairs = []
  for (let cardId = 1; cardId <= 8; cardId++) {
    for (let machineId = 1; machineId <= 5; machineId++) pairs.push({ cardId, machineId })
  }
  return pairs
}

const scenarios = {
  normal: {
    obligation: 20_000,
    availableCapital: 25_000,
    legalPairs: [
      { cardId: 1, machineId: 1 },
      { cardId: 2, machineId: 2 },
      { cardId: 3, machineId: 3 },
      { cardId: 4, machineId: 4 },
    ],
    evidence: [
      row({ kind: 'authorised', eventAt: '2026-12-01T10:00:00.000Z' }),
      row({ kind: 'zar_available', eventAt: '2026-12-01T16:00:00.000Z', settledZar: 8000 }),
    ],
    nowIso: '2026-12-02T09:00:00.000Z',
  },
  partial: {
    obligation: 20_000,
    availableCapital: 25_000,
    legalPairs: [
      { cardId: 1, machineId: 1 },
      { cardId: 2, machineId: 2 },
      { cardId: 3, machineId: 3 },
      { cardId: 4, machineId: 4 },
    ],
    evidence: [
      row({ kind: 'authorised', eventAt: '2026-12-01T10:00:00.000Z' }),
      row({
        kind: 'captured',
        eventAt: '2026-12-01T16:00:00.000Z',
        settledZar: 3000,
        requestedZar: 8000,
      }),
    ],
    nowIso: '2026-12-02T09:00:00.000Z',
  },
  decline: {
    obligation: 20_000,
    availableCapital: 25_000,
    legalPairs: [
      { cardId: 1, machineId: 1 },
      { cardId: 2, machineId: 2 },
      { cardId: 3, machineId: 3 },
      { cardId: 4, machineId: 4 },
    ],
    evidence: [
      row({ kind: 'authorised', eventAt: '2026-12-01T10:00:00.000Z' }),
      row({
        kind: 'declined',
        eventAt: '2026-12-01T16:00:00.000Z',
        causeClass: 'issuer_control_or_liquidity',
      }),
    ],
    nowIso: '2026-12-02T09:00:00.000Z',
  },
  insufficient_capital: {
    obligation: 20_000,
    availableCapital: 4_000,
    legalPairs: [
      { cardId: 1, machineId: 1 },
      { cardId: 2, machineId: 2 },
      { cardId: 3, machineId: 3 },
      { cardId: 4, machineId: 4 },
    ],
    evidence: [
      row({ kind: 'authorised', eventAt: '2026-12-01T10:00:00.000Z' }),
      row({ kind: 'zar_available', eventAt: '2026-12-01T16:00:00.000Z', settledZar: 8000 }),
    ],
    nowIso: '2026-12-02T09:00:00.000Z',
  },
  missing_evidence: {
    obligation: 20_000,
    availableCapital: 25_000,
    legalPairs: [
      { cardId: 1, machineId: 1 },
      { cardId: 2, machineId: 2 },
      { cardId: 3, machineId: 3 },
      { cardId: 4, machineId: 4 },
    ],
    evidence: [] as RouteEvidence[],
    nowIso: '2026-12-02T09:00:00.000Z',
  },
  correlated_decline: {
    obligation: 20_000,
    availableCapital: 25_000,
    legalPairs: [
      { cardId: 1, machineId: 1 },
      { cardId: 1, machineId: 2 },
      { cardId: 6, machineId: 1 },
      { cardId: 6, machineId: 4 },
      { cardId: 2, machineId: 3 },
    ],
    evidence: [
      row({
        kind: 'declined',
        eventAt: '2026-12-01T10:00:00.000Z',
        cardId: '1',
        posTerminalId: '1',
        causeClass: 'issuer_control_or_liquidity',
        economicPaymentId: 'p1',
      }),
      row({
        kind: 'declined',
        eventAt: '2026-12-01T11:00:00.000Z',
        cardId: '1',
        posTerminalId: '2',
        causeClass: 'issuer_control_or_liquidity',
        economicPaymentId: 'p2',
      }),
      row({
        kind: 'declined',
        eventAt: '2026-12-01T12:00:00.000Z',
        cardId: '6',
        posTerminalId: '1',
        causeClass: 'issuer_control_or_liquidity',
        economicPaymentId: 'p3',
      }),
    ],
    nowIso: '2026-12-02T09:00:00.000Z',
  },
  compliance_hold: {
    obligation: 20_000,
    availableCapital: 25_000,
    legalPairs: [
      { cardId: 2, machineId: 2 },
      { cardId: 3, machineId: 3 },
    ],
    evidence: [
      row({
        kind: 'zar_available',
        eventAt: '2026-12-01T16:00:00.000Z',
        cardId: '2',
        posTerminalId: '2',
        settledZar: 8000,
      }),
    ],
    nowIso: '2026-12-02T09:00:00.000Z',
  },
  many_pairs: {
    obligation: 40_000,
    availableCapital: 50_000,
    legalPairs: allPairs(),
    evidence: [
      row({
        kind: 'zar_available',
        eventAt: '2026-12-01T16:00:00.000Z',
        cardId: '1',
        posTerminalId: '1',
        settledZar: 8000,
        economicPaymentId: 'a',
      }),
      row({
        kind: 'zar_available',
        eventAt: '2026-12-01T17:00:00.000Z',
        cardId: '4',
        posTerminalId: '3',
        settledZar: 7000,
        economicPaymentId: 'b',
        requestedZar: 7000,
      }),
      row({
        kind: 'declined',
        eventAt: '2026-12-01T18:00:00.000Z',
        cardId: '7',
        posTerminalId: '5',
        economicPaymentId: 'c',
      }),
    ],
    nowIso: '2026-12-02T09:00:00.000Z',
  },
}

describe('live settlement engine', () => {
  it('is on and scores the account-rail corridor', () => {
    assert.equal(CONTROLLER_SWITCH.mode, 'live')
    assert.equal(liveEngineEnabled(), true)
    assert.equal(LIVE_SAC_WEIGHTS.version, 'sac-live-3')
    const decision = runLiveDeskEngine({
      ...scenarios.normal,
      rng: () => 0.3,
    })
    assert.equal(decision.pathUniverse, PATH_UNIVERSE_SIZE)
    assert.equal(decision.pathUniverse, 12_902_400)
    assert.equal(decision.livePaths, PATH_UNIVERSE_SIZE)
    assert.equal(livePathAt(0).live, true)
    assert.equal(livePathAt(PATH_UNIVERSE_SIZE - 1).live, true)
    assert.equal(scoreLivePath(PATH_UNIVERSE_SIZE - 1, () => 1).delivery, 1)
    assert.equal(decision.banks, 15)
    assert.equal(decision.mzAccounts, 3_360)
    assert.equal(decision.zaAccounts, 3_840)
    assert.equal(decision.scoredFloor, SCORED_PATH_FLOOR)
    assert.ok(decision.scoredPaths >= SCORED_PATH_FLOOR)
    assert.ok(decision.pathUniverse > decision.scoredPaths)
    assert.ok(decision.universePlaced > 0)
    assert.ok(decision.universePathsUsed > 0)
    assert.ok(decision.universePathsUsed <= decision.pathUniverse)
    assert.ok(decision.assignments.length > 0)
    assert.ok(decision.deployedAmount > 0)
    assert.ok(decision.deployedAmount <= 20_000)
    for (const item of decision.assignments) {
      const pathId = `card${item.cardId}__pos${item.machineId}`
      assert.ok(item.amount <= (decision.budgets[pathId] || 0) + 1e-6)
    }
    const groupUsed: Record<string, number> = { 'bank-a': 0, 'bank-b': 0, rail: 0 }
    for (const item of decision.assignments) {
      const pathId = `card${item.cardId}__pos${item.machineId}`
      const group = decision.pathGroups[pathId] || 'rail'
      groupUsed[group] = (groupUsed[group] || 0) + item.amount
    }
    assert.ok(groupUsed['bank-a'] <= (decision.budgetGroups['bank-a'] || 0) + 1e-6)
    assert.ok(groupUsed['bank-b'] <= (decision.budgetGroups['bank-b'] || 0) + 1e-6)
    assert.ok(groupUsed.rail <= (decision.budgetGroups.rail || 0) + 1e-6)
    const pairs = new Set(decision.assignments.map((item) => `${item.cardId}:${item.machineId}`))
    for (const key of pairs) {
      assert.ok(['1:1', '2:2', '3:3', '4:4'].includes(key))
    }
    assert.equal(decision.pathShortlist.scored, SCORED_PATH_FLOOR)
    assert.equal(decision.pathShortlist.unknownRoom, true)
    assert.equal(decision.pathShortlist.unknownRecord, true)
    assert.equal(decision.pathShortlist.short.length, 0)
    assert.equal(decision.parallelEvaluation.generated.scorable, 0)
    assert.equal(decision.parallelEvaluation.generated.structuralAccounts, true)
    assert.ok(decision.parallelEvaluation.operationalWithEvidence >= 1)
  })

  it('matches the previous production assignment baseline across representative scenarios', () => {
    assert.equal(baseline.capturedFrom, '51f6c4ea')
    for (const [name, input] of Object.entries(scenarios)) {
      const decision = runLiveDeskEngine({ ...input, rng: () => 0.3 })
      const expected = baseline.scenarios[name]
      assert.ok(expected, name)
      assert.deepEqual(decision.assignments, expected.assignments, name)
      assert.equal(decision.deployedAmount, expected.deployedAmount, name)
      assert.deepEqual(decision.amounts, expected.amounts, name)
      assert.equal(decision.reserveZar, expected.reserveZar, name)
      assert.equal(decision.replenishZar, expected.replenishZar, name)
      assert.equal(decision.deliveryProbability, expected.deliveryProbability, name)
    }
  })

  it('keeps live assignments unchanged when parallel evaluation fails', () => {
    const decision = runLiveDeskEngine({ ...scenarios.normal, rng: () => 0.3 })
    const failed = safeParallelEvaluation({
      legalPairs: scenarios.normal.legalPairs,
      evidence: scenarios.normal.evidence,
      belief: { asOfCycle: 0, regime: [1, 0, 0], paths: [], particleCount: 0 },
      paths: [],
      probe: 5_000,
      deployable: 20_000,
      liveAssignments: decision.assignments,
      liveDeliveryProbability: decision.deliveryProbability,
    })
    assert.equal(failed.failed, false)
    const exploded = safeParallelEvaluation({
      legalPairs: null as unknown as typeof scenarios.normal.legalPairs,
      evidence: scenarios.normal.evidence,
      belief: { asOfCycle: 0, regime: [1, 0, 0], paths: [], particleCount: 0 },
      paths: [],
      probe: 5_000,
      deployable: 20_000,
      liveAssignments: decision.assignments,
      liveDeliveryProbability: decision.deliveryProbability,
    })
    assert.equal(exploded.failed, true)
    assert.deepEqual(exploded.liveAssignments, decision.assignments)
    assert.deepEqual(decision.assignments, baseline.scenarios.normal.assignments)
  })

  it('records why a parallel recommendation cannot be generated without pair evidence', () => {
    const decision = runLiveDeskEngine({ ...scenarios.missing_evidence, rng: () => 0.3 })
    assert.equal(decision.parallelEvaluation.operationalScorable, 0)
    assert.equal(decision.parallelEvaluation.recommendation, null)
    assert.match(decision.parallelEvaluation.recommendationBlockedReason || '', /evidence/)
    assert.deepEqual(decision.assignments, baseline.scenarios.missing_evidence.assignments)
  })

  it('measures parallel evaluation latency beside an unchanged live decision', () => {
    const started = Date.now()
    const decision = runLiveDeskEngine({ ...scenarios.many_pairs, rng: () => 0.3 })
    const totalMs = Date.now() - started
    assert.ok(decision.parallelEvaluation.latencyMs >= 0)
    assert.ok(decision.parallelEvaluation.latencyMs <= totalMs + 5)
    assert.deepEqual(decision.assignments, baseline.scenarios.many_pairs.assignments)
  })

  it('caps paths that share an issuer, card, acquirer or POS', () => {
    const belief = filterCapacityBelief(
      [
        { id: 'card1__pos1', groupId: 'card1', mu: Math.log(80_000), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
        { id: 'card6__pos2', groupId: 'card6', mu: Math.log(80_000), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
        { id: 'card1__pos4', groupId: 'card1', mu: Math.log(80_000), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
      ],
      [],
      0,
      { ...defaultBeliefConfig(3), particleCount: 80 },
    )
    const shared = sharedResourceCaps(
      [
        { cardId: 1, machineId: 1 },
        { cardId: 6, machineId: 2 },
        { cardId: 1, machineId: 4 },
      ],
      belief,
    )
    assert.ok(shared.caps['issuer:fnb-mozambique'] > 0)
    assert.ok(shared.caps['card:1'] > 0)
    assert.ok(shared.caps['acquirer:fnb'] > 0)
    assert.deepEqual(shared.groupsByPath['card1__pos1'].sort(), [
      'acquirer:fnb',
      'card:1',
      'issuer:fnb-mozambique',
    ])
    assert.ok(shared.groupsByPath['card6__pos2'].includes('issuer:fnb-mozambique'))
    assert.ok(shared.groupsByPath['card6__pos2'].includes('acquirer:fnb'))
    assert.equal(shared.caps['pos:1'], undefined)
  })
})
