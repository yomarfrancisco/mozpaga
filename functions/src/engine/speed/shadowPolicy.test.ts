import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { EFT_ROUTES, selectEftRoute } from '../../treasury/eftRouteCatalog'
import { chooseEftRouteBySpeed } from './liveChoice'
import { WIDE_SPEED_PRIOR } from './learn'
import { mapResidualCorridor, residualAccountRailPaths } from './residualPathMap'
import { joinPaymentClocks } from './clockJoin'
import { learnHierarchicalSpeeds } from './hierarchicalSpeed'
import { compareSpeedPolicies } from './policyCompare'
import { joinPaymentRecords } from './learn'
import { buildRouteEvidence } from '../belief/evidence'

describe('shadow speed policy and path identity', () => {
  it('maps each live residual corridor onto a distinct account-rail path', () => {
    const mapped = residualAccountRailPaths()
    assert.equal(mapped.length, EFT_ROUTES.length)
    assert.equal(new Set(mapped.map((row) => row.accountRailId)).size, mapped.length)
    const goblin = mapResidualCorridor('moza__goblin__econometrica_capitec')
    const wolf = mapResidualCorridor('moza__wolf_digital__wolf_fnb')
    assert.equal(goblin?.mzBankId, 'moza')
    assert.equal(wolf?.mzBankId, 'moza')
    assert.notEqual(goblin?.accountRailId, wolf?.accountRailId)
    assert.equal(goblin?.zaBankId, 'capitec')
    assert.equal(wolf?.zaBankId, 'fnb_za')
  })

  it('keeps live residual choice on the shipped chooser', () => {
    const clockMs = Date.parse('2026-12-30T08:00:00.000Z')
    const fast = EFT_ROUTES[EFT_ROUTES.length - 1]!
    const learned = EFT_ROUTES.map((route) =>
      route.key === fast.key
        ? {
            pathId: route.key,
            meanHours: 6,
            sdHours: 1,
            meanCapacityZar: 20000,
            sdCapacityZar: 1000,
            sampleCount: 2,
            waitingCount: 0,
          }
        : { pathId: route.key, ...WIDE_SPEED_PRIOR }
    )
    const chosen = chooseEftRouteBySpeed({ clockMs, amountZar: 8000, learned })
    assert.equal(chosen.route.key, fast.key)
    assert.equal(chosen.usedSpeed, true)
  })

  it('lets one finished payment move hierarchical speed only a little, and keeps borrowed evidence labelled', () => {
    const pathId = 'moza__goblin__econometrica_capitec'
    const other = 'moza__wolf_digital__wolf_fnb'
    const learned = learnHierarchicalSpeeds([
      { pathId, paymentId: 'pay-1', amountZar: 8000, hours: 5, censored: false },
    ])
    const direct = learned.find((row) => row.pathId === pathId)!
    assert.equal(direct.directCount, 1)
    assert.equal(direct.borrowedFrom, 'path')
    assert.ok(direct.meanHours > 5)
    assert.ok(direct.meanHours < 12)
    const borrowed = learnHierarchicalSpeeds([
      { pathId, paymentId: 'pay-1', amountZar: 8000, hours: 5, censored: false },
      { pathId: other, paymentId: 'pay-2', amountZar: 8000, hours: 12, censored: true },
    ]).find((row) => row.pathId === other)
    assert.ok(borrowed)
    assert.equal(borrowed?.directCount, 0)
    assert.notEqual(borrowed?.borrowedFrom, 'path')
  })

  it('compares current, sample-floor and uncertainty-aware policies without changing live choice', () => {
    const clockMs = Date.parse('2026-12-30T08:00:00.000Z')
    const weekday = selectEftRoute(clockMs)
    const fast = EFT_ROUTES.find((route) => route.key === 'moza__goblin__econometrica_capitec')!
    const learned = [
      {
        pathId: fast.key,
        meanHours: 5,
        sdHours: 6,
        meanCapacityZar: 20000,
        sdCapacityZar: 1000,
        sampleCount: 1,
        waitingCount: 0,
      },
    ]
    const compared = compareSpeedPolicies({
      clockMs,
      amountZar: 8000,
      learned,
      hoursLeft: 18,
    })
    assert.equal(compared.current.pathId, fast.key)
    assert.notEqual(compared.sampleFloor.pathId, fast.key)
    assert.notEqual(compared.uncertaintyAware.pathId, fast.key)
    const late = compareSpeedPolicies({
      clockMs,
      amountZar: 8000,
      learned,
      hoursLeft: 6,
    })
    assert.equal(late.uncertaintyAware.pathId, weekday.key)
    const live = chooseEftRouteBySpeed({ clockMs, amountZar: 8000, learned })
    assert.equal(live.route.key, compared.current.pathId)
  })

  it('joins capital-recovery and customer-settlement clocks when a payout can be matched', () => {
    const start = buildRouteEvidence({
      source: 'production',
      provenance: 'bank_mail',
      attemptEligibility: 'eligible_submitted',
      causeClass: 'unknown',
      merchantPrincipalId: 'client',
      invoiceIssuerEntityId: 'supplier',
      mozambiqueBuyerId: null,
      cardId: null,
      cardIssuerBankId: 'moza',
      posTerminalId: null,
      acquirerBankId: null,
      invoiceId: null,
      economicPaymentId: 'pay-clock-1',
      testRunId: null,
      cycleNumber: null,
      requestedZar: 8000,
      settledZar: null,
      eventAt: '2026-12-30T08:00:00.000Z',
      settledAt: null,
      notes: [],
      channel: 'eft',
      eftCorridorId: 'moza__goblin__econometrica_capitec',
      matchStatus: 'matched',
      clocks: {
        accepted: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
        floatCommitted: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
        bankInstructed: { at: '2026-12-30T08:00:00.000Z', source: 'bank_stated' },
        customerPaid: { at: null, source: 'missing' },
        bankEvidenceReceived: { at: null, source: 'missing' },
        floatFree: { at: null, source: 'missing' },
      },
      clockStatus: 'waiting',
      kind: 'authorised',
    })
    const finish = buildRouteEvidence({
      source: 'production',
      provenance: 'bank_mail',
      attemptEligibility: 'eligible_submitted',
      causeClass: 'unknown',
      merchantPrincipalId: 'client',
      invoiceIssuerEntityId: 'supplier',
      mozambiqueBuyerId: null,
      cardId: null,
      cardIssuerBankId: 'moza',
      posTerminalId: null,
      acquirerBankId: null,
      invoiceId: null,
      economicPaymentId: 'pay-clock-1',
      testRunId: null,
      cycleNumber: null,
      requestedZar: 8000,
      settledZar: 8000,
      eventAt: '2026-12-30T13:00:00.000Z',
      settledAt: '2026-12-30T13:00:00.000Z',
      notes: [],
      channel: 'eft',
      eftCorridorId: 'moza__goblin__econometrica_capitec',
      matchStatus: 'matched',
      clocks: {
        accepted: { at: null, source: 'missing' },
        floatCommitted: { at: null, source: 'missing' },
        bankInstructed: { at: null, source: 'missing' },
        customerPaid: { at: null, source: 'missing' },
        bankEvidenceReceived: { at: '2026-12-30T13:05:00.000Z', source: 'recorded_by_us' },
        floatFree: { at: '2026-12-30T13:00:00.000Z', source: 'bank_stated' },
      },
      clockStatus: 'complete',
      kind: 'zar_available',
    })
    const payment = joinPaymentRecords([start, finish], { 'pay-clock-1': 'yes' })[0]!
    const unmatched = joinPaymentClocks(payment, [])
    assert.equal(unmatched.capitalRecoveryHours, 5)
    assert.equal(unmatched.customerSettlementHours, null)
    assert.equal(unmatched.clocksJoined, false)
    const joined = joinPaymentClocks(payment, [
      {
        deskPaymentId: 'pay-clock-1',
        clocks: { customerPaid: { at: '2026-12-30T15:00:00.000Z', source: 'recorded_by_us' } },
      },
    ])
    assert.equal(joined.customerSettlementHours, 7)
    assert.equal(joined.clocksJoined, true)
    assert.equal(joined.clocksCoincide, false)
  })
})
