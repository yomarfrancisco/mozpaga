import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRouteEvidence } from '../belief/evidence'
import type { NewRouteEvidenceInput, RouteEvidence } from '../belief/types'
import { replayEvidence } from './replay'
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
    cardId: 'card-a',
    cardIssuerBankId: 'issuer-a',
    posTerminalId: 'pos-a',
    acquirerBankId: 'acquirer-a',
    invoiceId: 'inv-a',
    economicPaymentId: partial.economicPaymentId || 'pay-a',
    testRunId: 'replay-1',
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

describe('replay', () => {
  it('logs every decision and writes no balance or settlement', () => {
    assert.equal(CONTROLLER_SWITCH.enabled, false)
    const result = replayEvidence(
      [
        row({ kind: 'authorised', eventAt: '2026-12-01T10:00:00.000Z', economicPaymentId: 'p1' }),
        row({
          kind: 'zar_available',
          eventAt: '2026-12-01T16:00:00.000Z',
          economicPaymentId: 'p1',
          settledZar: 8000,
        }),
      ],
      '2026-12-01'
    )
    assert.equal(result.wroteBalance, false)
    assert.equal(result.markedSettled, false)
    assert.equal(result.decisions.length, 1)
    const decision = result.decisions[0]
    assert.equal(decision.modelVersion, 'policy-b-replay-0')
    assert.equal(decision.propensity, 1)
    assert.equal(decision.ran, null)
    assert.ok(decision.seen)
    assert.ok(decision.proposed)
    assert.ok(decision.corrected)
  })

  it('does not treat a late bank message as known on the arrival day before it arrives', () => {
    const result = replayEvidence(
      [
        row({
          kind: 'authorised',
          eventAt: '2026-12-01T10:00:00.000Z',
          ingestedAt: '2026-12-03T10:00:00.000Z',
          economicPaymentId: 'late-1',
        }),
        row({
          kind: 'authorised',
          eventAt: '2026-12-02T10:00:00.000Z',
          ingestedAt: '2026-12-02T10:00:00.000Z',
          economicPaymentId: 'same-day',
        }),
      ],
      '2026-12-01'
    )
    const day0 = result.decisions.find((item) => item.executionDate === '2026-12-01')
    const day1 = result.decisions.find((item) => item.executionDate === '2026-12-02')
    const day2 = result.decisions.find((item) => item.executionDate === '2026-12-03')
    assert.ok(day0)
    assert.equal(day0!.knownObservationCount, 0)
    assert.equal(day0!.lateMessagesHeldBack, 1)
    assert.ok(day1)
    assert.equal(day1!.lateMessagesHeldBack, 1)
    assert.ok(day2)
    assert.equal(day2!.lateMessagesHeldBack, 0)
    assert.ok(day2!.knownObservationCount >= 2)
  })
})
