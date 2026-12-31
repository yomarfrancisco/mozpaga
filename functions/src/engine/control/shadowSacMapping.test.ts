import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRouteEvidence } from '../belief/evidence'
import type { NewRouteEvidenceInput, RouteEvidence } from '../belief/types'
import { runLiveDeskEngine } from '../liveEngine'
import { runShadowSacMapping } from './shadowSacMapping'

function row(partial: Partial<NewRouteEvidenceInput> & Pick<NewRouteEvidenceInput, 'kind' | 'eventAt'>): RouteEvidence {
  return buildRouteEvidence({
    source: 'production',
    provenance: 'bank_mail',
    trustClass: 'verified_bank',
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
    testRunId: 'shadow-map-1',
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

const pairs = [
  { cardId: 1, machineId: 1 },
  { cardId: 2, machineId: 2 },
  { cardId: 3, machineId: 3 },
  { cardId: 4, machineId: 4 },
]

function budgetEntries(budgets: Record<string, number>): Array<[string, number]> {
  return Object.entries(budgets)
    .map(([pathId, amount]) => [pathId, Math.round(amount * 100) / 100] as [string, number])
    .sort((a, b) => a[0].localeCompare(b[0]))
}

describe('shadow SAC mapping', () => {
  it('keeps the same path budgets when identical legal pairs are reordered', () => {
    const input = {
      obligation: 20_000,
      availableCapital: 25_000,
      evidence: [] as RouteEvidence[],
      nowIso: '2026-12-02T09:00:00.000Z',
      rng: () => 0.3,
    }
    const forward = runShadowSacMapping({ ...input, legalPairs: pairs })
    const reversed = runShadowSacMapping({ ...input, legalPairs: [...pairs].reverse() })
    assert.deepEqual(forward.slots, reversed.slots)
    assert.deepEqual(budgetEntries(forward.budgets), budgetEntries(reversed.budgets))
    assert.equal(forward.slots['bank-a'][0], 'card1__pos1')
  })

  it('gives the bank-a slot to the path with stronger delivery evidence, regardless of input order', () => {
    const evidence = [
      row({
        kind: 'authorised',
        eventAt: '2026-12-01T10:00:00.000Z',
        cardId: '4',
        posTerminalId: '4',
        economicPaymentId: 'pay-4a',
      }),
      row({
        kind: 'zar_available',
        eventAt: '2026-12-01T16:00:00.000Z',
        cardId: '4',
        posTerminalId: '4',
        settledZar: 8000,
        economicPaymentId: 'pay-4a',
      }),
      row({
        kind: 'declined',
        eventAt: '2026-12-01T11:00:00.000Z',
        cardId: '1',
        posTerminalId: '1',
        economicPaymentId: 'pay-1a',
      }),
    ]
    const input = {
      obligation: 20_000,
      availableCapital: 25_000,
      evidence,
      nowIso: '2026-12-02T09:00:00.000Z',
      rng: () => 0.3,
    }
    const forward = runShadowSacMapping({ ...input, legalPairs: pairs })
    const reversed = runShadowSacMapping({ ...input, legalPairs: [...pairs].reverse() })
    assert.equal(forward.slots['bank-a'][0], 'card4__pos4')
    assert.deepEqual(forward.slots, reversed.slots)
    assert.deepEqual(budgetEntries(forward.budgets), budgetEntries(reversed.budgets))
  })

  it('breaks equal delivery and capacity ties by path id, not by input order', () => {
    const tied = [
      { cardId: 8, machineId: 2 },
      { cardId: 3, machineId: 9 },
      { cardId: 5, machineId: 1 },
    ]
    const input = {
      obligation: 12_000,
      availableCapital: 18_000,
      evidence: [] as RouteEvidence[],
      nowIso: '2026-12-02T09:00:00.000Z',
      rng: () => 0.3,
    }
    const first = runShadowSacMapping({ ...input, legalPairs: tied })
    const second = runShadowSacMapping({ ...input, legalPairs: [...tied].reverse() })
    assert.deepEqual(
      first.ranked.map((row) => row.pathId),
      ['card3__pos9', 'card5__pos1', 'card8__pos2']
    )
    assert.deepEqual(first.slots, second.slots)
    assert.deepEqual(budgetEntries(first.budgets), budgetEntries(second.budgets))
  })

  it('ranks a higher-capacity path ahead of a thinner path, regardless of input order', () => {
    const evidence = [
      ...[1, 2, 3, 4].map((index) =>
        row({
          kind: 'zar_available',
          eventAt: `2026-12-01T1${index}:00:00.000Z`,
          cardId: '2',
          posTerminalId: '2',
          requestedZar: 70_000,
          settledZar: 70_000,
          economicPaymentId: `pay-2-cap-${index}`,
        })
      ),
      ...[1, 2, 3, 4].map((index) =>
        row({
          kind: 'declined',
          eventAt: `2026-12-01T1${index}:30:00.000Z`,
          cardId: '4',
          posTerminalId: '4',
          requestedZar: 70_000,
          causeClass: 'issuer_control_or_liquidity',
          economicPaymentId: `pay-4-cap-${index}`,
        })
      ),
    ]
    const input = {
      obligation: 20_000,
      availableCapital: 25_000,
      evidence,
      nowIso: '2026-12-02T09:00:00.000Z',
      rng: () => 0.3,
    }
    const forward = runShadowSacMapping({ ...input, legalPairs: pairs })
    const reversed = runShadowSacMapping({ ...input, legalPairs: [...pairs].reverse() })
    const card2 = forward.ranked.find((row) => row.pathId === 'card2__pos2')
    const card4 = forward.ranked.find((row) => row.pathId === 'card4__pos4')
    assert.ok(card2 && card4)
    assert.ok(
      Math.abs(card2.meanCapacity - card4.meanCapacity) > Math.max(card2.sdCapacity, card4.sdCapacity) ||
        card2.delivery > card4.delivery
    )
    assert.ok(forward.ranked.findIndex((row) => row.pathId === 'card2__pos2') < forward.ranked.findIndex((row) => row.pathId === 'card4__pos4'))
    assert.deepEqual(forward.slots, reversed.slots)
    assert.deepEqual(budgetEntries(forward.budgets), budgetEntries(reversed.budgets))
  })

  it('recomputes slots when the eligible path set changes, and stays order-invariant', () => {
    const reduced = pairs.slice(1)
    const input = {
      obligation: 20_000,
      availableCapital: 25_000,
      evidence: [] as RouteEvidence[],
      nowIso: '2026-12-02T09:00:00.000Z',
      rng: () => 0.3,
    }
    const forward = runShadowSacMapping({ ...input, legalPairs: reduced })
    const reversed = runShadowSacMapping({ ...input, legalPairs: [...reduced].reverse() })
    assert.equal(forward.slots['bank-a'][0], 'card2__pos2')
    assert.equal(forward.slots.rail.includes('card1__pos1'), false)
    assert.deepEqual(forward.slots, reversed.slots)
    assert.deepEqual(budgetEntries(forward.budgets), budgetEntries(reversed.budgets))
  })

  it('does not change live engine assignments', () => {
    const input = {
      obligation: 20_000,
      availableCapital: 25_000,
      legalPairs: pairs,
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
    const live = runLiveDeskEngine(input)
    const shadow = runShadowSacMapping(input)
    assert.ok(live.assignments.length > 0)
    assert.ok(Object.keys(shadow.budgets).length > 0)
    const liveAgain = runLiveDeskEngine(input)
    assert.deepEqual(live.assignments, liveAgain.assignments)
  })
})
