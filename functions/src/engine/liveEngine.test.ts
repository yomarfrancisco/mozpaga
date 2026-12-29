import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRouteEvidence } from './belief/evidence'
import type { NewRouteEvidenceInput, RouteEvidence } from './belief/types'
import { liveEngineEnabled, runLiveDeskEngine, sharedResourceCaps } from './liveEngine'
import { defaultBeliefConfig, filterCapacityBelief } from './belief/capacityBelief'
import { PATH_UNIVERSE_SIZE, SCORED_PATH_FLOOR, livePathAt, scoreLivePath } from './allocation/pathUniverse'
import { LIVE_SAC_WEIGHTS } from './control/sacLiveWeights'
import { CONTROLLER_SWITCH } from './control/shadowLog'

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

describe('live settlement engine', () => {
  it('is on and scores the account-rail corridor', () => {
    assert.equal(CONTROLLER_SWITCH.mode, 'live')
    assert.equal(liveEngineEnabled(), true)
    assert.equal(LIVE_SAC_WEIGHTS.version, 'sac-live-3')
    const decision = runLiveDeskEngine({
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
          kind: 'zar_available',
          eventAt: '2026-12-01T16:00:00.000Z',
          settledZar: 8000,
        }),
      ],
      nowIso: '2026-12-02T09:00:00.000Z',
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
    for (const row of decision.assignments) {
      const pathId = `card${row.cardId}__pos${row.machineId}`
      assert.ok(row.amount <= (decision.budgets[pathId] || 0) + 1e-6)
    }
    const groupUsed: Record<string, number> = { 'bank-a': 0, 'bank-b': 0, rail: 0 }
    for (const row of decision.assignments) {
      const pathId = `card${row.cardId}__pos${row.machineId}`
      const group = decision.pathGroups[pathId] || 'rail'
      groupUsed[group] = (groupUsed[group] || 0) + row.amount
    }
    assert.ok(groupUsed['bank-a'] <= (decision.budgetGroups['bank-a'] || 0) + 1e-6)
    assert.ok(groupUsed['bank-b'] <= (decision.budgetGroups['bank-b'] || 0) + 1e-6)
    assert.ok(groupUsed.rail <= (decision.budgetGroups.rail || 0) + 1e-6)
    const pairs = new Set(decision.assignments.map((row) => `${row.cardId}:${row.machineId}`))
    for (const key of pairs) {
      assert.ok(['1:1', '2:2', '3:3', '4:4'].includes(key))
    }
    assert.equal(decision.pathShortlist.scored, SCORED_PATH_FLOOR)
    assert.equal(decision.pathShortlist.unknownRoom, true)
    assert.equal(decision.pathShortlist.unknownRecord, true)
    assert.equal(decision.pathShortlist.short.length, 0)
  })

  it('keeps the same live assignments when the shortlist is recorded beside the decision', () => {
    const input = {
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
          kind: 'zar_available',
          eventAt: '2026-12-01T16:00:00.000Z',
          settledZar: 8000,
        }),
      ],
      nowIso: '2026-12-02T09:00:00.000Z',
      rng: () => 0.3,
    }
    const first = runLiveDeskEngine(input)
    const second = runLiveDeskEngine(input)
    assert.deepEqual(first.assignments, second.assignments)
    assert.equal(first.deployedAmount, second.deployedAmount)
    assert.ok(first.assignments.length > 0)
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
      { ...defaultBeliefConfig(3), particleCount: 80 }
    )
    const shared = sharedResourceCaps(
      [
        { cardId: 1, machineId: 1 },
        { cardId: 6, machineId: 2 },
        { cardId: 1, machineId: 4 },
      ],
      belief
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
