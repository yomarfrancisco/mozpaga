import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildRouteEvidence } from '../engine/belief/evidence'
import { observationsFromEvidence } from '../engine/belief/capacityBelief'
import type { NewRouteEvidenceInput } from '../engine/belief/types'
import {
  chooserRecord,
  defaultClocks,
  deskPaymentId,
  evidenceFingerprint,
  parseBankStatedAt,
  payoutSkipAfterTurnaway,
  readRecordSaveFailureCount,
  resetRecordSaveFailureCount,
  saveRecordFailOpen,
  trainsModel,
} from './paymentClocks'
import { recordTurnawayThenSkip } from './recordProduction'

function base(partial: Partial<NewRouteEvidenceInput> & Pick<NewRouteEvidenceInput, 'kind' | 'eventAt'>) {
  return buildRouteEvidence({
    source: 'production',
    provenance: 'desk_confirm',
    attemptEligibility: 'eligible_submitted',
    causeClass: 'unknown',
    merchantPrincipalId: 'lemon_economics',
    invoiceIssuerEntityId: 'lemon_economics',
    mozambiqueBuyerId: null,
    cardId: '5',
    cardIssuerBankId: 'moza',
    posTerminalId: '1',
    acquirerBankId: 'fnb',
    invoiceId: 'inv-1',
    economicPaymentId: 'run-c1-5-1-v1',
    testRunId: 'run',
    cycleNumber: 1,
    requestedZar: 8000,
    settledZar: null,
    settledAt: null,
    notes: [],
    ...partial,
  })
}

describe('payment clocks', () => {
  it('keeps six clocks separate and marks a new authorisation as waiting', () => {
    const row = base({ kind: 'authorised', eventAt: '2026-12-30T08:00:00.000Z' })
    assert.equal(row.clockStatus, 'waiting')
    assert.equal(row.clocks?.accepted.source, 'recorded_by_us')
    assert.equal(row.clocks?.floatCommitted.source, 'inferred')
    assert.equal(row.clocks?.bankInstructed.source, 'inferred')
    assert.equal(row.clocks?.customerPaid.source, 'missing')
    assert.equal(row.clocks?.bankEvidenceReceived.source, 'missing')
    assert.equal(row.clocks?.floatFree.source, 'missing')
    assert.equal(row.trainEligible, true)
    assert.equal(row.recordOrigin, 'system')
  })

  it('reads Mozambique and South African bank email times as ISO', () => {
    assert.equal(parseBankStatedAt('12/10/2026 09:15', '2026-10-12T10:00:00.000Z'), '2026-10-12T07:15:00.000Z')
    assert.equal(parseBankStatedAt('12-10-2026 09:15', '2026-10-12T10:00:00.000Z'), '2026-10-12T07:15:00.000Z')
    assert.equal(parseBankStatedAt('20Oct 04:31', '2026-10-20T08:00:00.000Z'), '2026-10-20T02:31:00.000Z')
    assert.equal(parseBankStatedAt('2 Oct 10:00', '2026-10-02T12:00:00.000Z'), '2026-10-02T08:00:00.000Z')
    assert.equal(parseBankStatedAt('2026-12-30T09:15:00.000Z'), '2026-12-30T09:15:00.000Z')
  })

  it('reads a yearless bank time as the latest occurrence not after receipt', () => {
    const received = '2027-01-02T10:00:00.000Z'
    assert.equal(parseBankStatedAt('30Dec 14:40', received), '2026-12-30T12:40:00.000Z')
    assert.equal(parseBankStatedAt('2Jan 10:00', received), '2027-01-02T08:00:00.000Z')
    assert.equal(parseBankStatedAt('2 Jan 11:00', received), '2027-01-02T09:00:00.000Z')
  })

  it('marks a bank date finish as bank-stated and does not treat waiting as failed', () => {
    const clocks = defaultClocks({
      kind: 'zar_available',
      eventAt: '18 August 2026',
      settledAt: '18 August 2026',
      ingestedAt: '2026-08-18T08:10:00.000Z',
      provenance: 'bank_mail',
    })
    assert.equal(clocks.floatFree.source, 'bank_stated')
    assert.equal(clocks.customerPaid.source, 'missing')
    assert.equal(clocks.bankEvidenceReceived.source, 'recorded_by_us')
    const waiting = base({ kind: 'authorised', eventAt: '2026-12-30T08:00:00.000Z' })
    assert.notEqual(waiting.kind, 'declined')
    assert.equal(waiting.clockStatus, 'waiting')
  })

  it('uses one desk payment id from invoice through settlement', () => {
    assert.equal(
      deskPaymentId({ testRunId: 'runA', cycleNumber: 3, cardId: 5, machineId: 1 }),
      'runA-c3-5-1-v1'
    )
  })

  it('does not train on hand edits, simulations, or planned rows', () => {
    assert.equal(trainsModel({ trainEligible: false, recordOrigin: 'hand_edit', source: 'production' }), false)
    assert.equal(trainsModel({ trainEligible: true, recordOrigin: 'simulation', source: 'simulation' }), false)
    assert.equal(trainsModel({ trainEligible: true, recordOrigin: 'planned', source: 'production' }), false)
    assert.equal(trainsModel({ source: 'production' }), true)
  })

  it('records whether the engine or a fallback chose the route', () => {
    assert.deepEqual(
      chooserRecord({ engineUsed: true, engineVersion: 'settlement-engine-8', fallbackVersion: 'ops-1' }),
      { kind: 'engine', version: 'settlement-engine-8' }
    )
    assert.deepEqual(
      chooserRecord({ engineUsed: false, engineVersion: 'settlement-engine-8', fallbackVersion: 'ops-1' }),
      { kind: 'fallback', version: 'ops-1' }
    )
  })

  it('drops hand-edited evidence from capacity observations', () => {
    const live = base({ kind: 'authorised', eventAt: '2026-12-30T08:00:00.000Z' })
    const edited = { ...live, observationId: 'hand-1', trainEligible: false, recordOrigin: 'hand_edit' as const }
    const observations = observationsFromEvidence([live, edited], (row) => row.issuerAcquirerPairId, '2026-12-30')
    assert.equal(observations.length, 1)
    assert.equal(observations[0]?.kind, 'authorised')
  })

  it('changes fingerprint when a hand edit rewrites the amount', () => {
    const row = base({ kind: 'authorised', eventAt: '2026-12-30T08:00:00.000Z' })
    const edited = { ...row, requestedZar: 9000 }
    assert.notEqual(evidenceFingerprint(row), evidenceFingerprint(edited))
  })

  it('keeps the same fingerprint when Firestore returns the fields in another order', () => {
    const row = base({ kind: 'authorised', eventAt: '2026-12-30T08:00:00.000Z' })
    const reordered = {
      ...row,
      clocks: {
        floatFree: row.clocks!.floatFree,
        customerPaid: row.clocks!.customerPaid,
        bankEvidenceReceived: row.clocks!.bankEvidenceReceived,
        bankInstructed: row.clocks!.bankInstructed,
        floatCommitted: row.clocks!.floatCommitted,
        accepted: row.clocks!.accepted,
      },
    }
    assert.equal(evidenceFingerprint(row), evidenceFingerprint(reordered))
  })

  it('notices edits to the bank, route, eligibility or decline reason', () => {
    const row = base({
      kind: 'declined',
      eventAt: '2026-12-30T08:00:00.000Z',
      notes: ['Reason: insufficient funds'],
    })
    assert.notEqual(evidenceFingerprint(row), evidenceFingerprint({ ...row, acquirerBankId: 'capitec' }))
    assert.notEqual(evidenceFingerprint(row), evidenceFingerprint({ ...row, cardId: '9', posTerminalId: '2' }))
    assert.notEqual(evidenceFingerprint(row), evidenceFingerprint({ ...row, attemptEligibility: 'ineligible' }))
    assert.notEqual(
      evidenceFingerprint(row),
      evidenceFingerprint({ ...row, notes: ['Reason: card limit'], causeClass: 'card_limit' })
    )
  })

  it('lets the simulator use simulated rows and keeps them out of live training', () => {
    const simulated = base({
      kind: 'authorised',
      eventAt: '2026-12-30T08:00:00.000Z',
      source: 'simulation',
      provenance: 'simulation',
    })
    assert.equal(simulated.recordOrigin, 'simulation')
    assert.equal(simulated.trainEligible, false)
    assert.equal(
      observationsFromEvidence([simulated], (row) => row.issuerAcquirerPairId, '2026-12-30').length,
      0
    )
    assert.equal(
      observationsFromEvidence([simulated], (row) => row.issuerAcquirerPairId, '2026-12-30', 'simulation').length,
      1
    )
  })

  it('does not count a repeated save of an existing record as a failure', async () => {
    resetRecordSaveFailureCount()
    const saved = await saveRecordFailOpen('demo', async () => {
      const error = new Error('already exists') as Error & { code: string }
      error.code = 'already-exists'
      throw error
    })
    assert.equal(saved, null)
    assert.equal(readRecordSaveFailureCount(), 0)
  })

  it('counts a failed record save', async () => {
    resetRecordSaveFailureCount()
    await saveRecordFailOpen('demo', async () => {
      throw new Error('save failed')
    })
    assert.equal(readRecordSaveFailureCount(), 1)
  })

  it('keeps the same skip when a turnaway record fails to save', async () => {
    const before = payoutSkipAfterTurnaway('daily_cap', 'none')
    const saved = await saveRecordFailOpen('customerTurnaway', async () => {
      throw new Error('firestore unavailable')
    })
    const after = payoutSkipAfterTurnaway('daily_cap', 'none')
    assert.equal(saved, null)
    assert.deepEqual(after, before)
    assert.deepEqual(after, { converted: false, zarAmount: 0, skipped: 'daily_cap', mode: 'none' })
  })

  it('returns the daily-cap skip even when the turnaway writer throws', async () => {
    const result = await recordTurnawayThenSkip(
      {
        userId: 'user-1',
        creditKey: 'credit-1',
        amount: 1200,
        currency: 'MZN',
        reason: 'daily_cap',
        skipped: 'daily_cap',
        mode: 'none',
      },
      async () => {
        throw new Error('firestore unavailable')
      }
    )
    assert.deepEqual(result, { converted: false, zarAmount: 0, skipped: 'daily_cap', mode: 'none' })
  })

  it('returns the same paid skip for no_rate and reserve_short after a failed save', async () => {
    for (const skipped of ['no_rate', 'reserve_short'] as const) {
      const result = await recordTurnawayThenSkip(
        {
          userId: 'user-1',
          creditKey: 'credit-1',
          amount: 800,
          currency: 'MZN',
          reason: skipped,
          skipped,
          mode: skipped === 'reserve_short' ? 'none' : undefined,
        },
        async () => {
          throw new Error('firestore unavailable')
        }
      )
      assert.equal(result.converted, false)
      assert.equal(result.zarAmount, 0)
      assert.equal(result.skipped, skipped)
    }
  })
})
