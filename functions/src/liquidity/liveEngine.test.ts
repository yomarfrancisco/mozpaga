import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRouteEvidence } from '../belief/evidence'
import type { NewRouteEvidenceInput, RouteEvidence } from '../belief/types'
import { liveEngineEnabled, runLiveDeskEngine } from './liveEngine'
import { PATH_UNIVERSE_SIZE } from './pathUniverse'
import { LIVE_SAC_WEIGHTS } from './sacLiveWeights'
import { CONTROLLER_SWITCH } from './shadowLog'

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
  it('is on and scores the published path universe', () => {
    assert.equal(CONTROLLER_SWITCH.mode, 'live')
    assert.equal(liveEngineEnabled(), true)
    assert.equal(LIVE_SAC_WEIGHTS.version, 'sac-live-2')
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
    assert.equal(decision.banks, 15)
    assert.equal(decision.scoredPaths, 22_400)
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
  })
})
