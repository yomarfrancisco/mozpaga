import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildCycleRiskWire } from './cycleRisk'
import { buildCycleRiskIndicators } from './cycleRiskIndicators'

describe('cycle risk wire', () => {
  it('returns unassessed risk fields and no placeholder cycles', () => {
    const wire = buildCycleRiskWire({ nowMs: 1_797_422_400_000, cycleHints: [] })
    assert.equal(wire.assessment.empirical, false)
    assert.equal(wire.assessment.status, 'unassessed')
    assert.equal(wire.assessment.model, null)
    assert.equal(wire.assessment.sources.risk, 'unavailable')
    assert.equal(wire.assessment.sources.drivers, 'unavailable')
    assert.equal(wire.assessment.sources.cycles, 'unavailable')
    assert.equal(wire.assessment.historyStatus, 'insufficient')
    assert.equal(wire.risk, null)
    assert.equal(wire.level, 'unassessed')
    assert.deepEqual(wire.drivers, [])
    assert.equal(wire.cycles.length, 0)
  })

  it('publishes accounting cycle rows without on-time performance', () => {
    const hints = [
      {
        cycleDay: '2026-12-10',
        status: 'settled',
        committedAtMs: 1_797_000_000_000,
        settledAtMs: 1_797_000_000_000 + 24.58 * 3_600_000,
        filledUsdc: 0,
        demandUsdc: 2000,
      },
    ]
    const wire = buildCycleRiskWire({ nowMs: 1_797_422_400_000, cycleHints: hints })
    assert.equal(wire.assessment.sources.cycles, 'accounting')
    assert.equal(wire.cycles.length, 1)
    assert.equal(wire.cycles[0]?.accountingIntervalHours, 24.58)
    assert.equal(wire.cycles[0]?.onTime, null)
    assert.equal(wire.cycles[0]?.capitalDeployed, false)
    assert.equal(wire.assessment.historyStatus, 'insufficient')
  })
})

describe('cycle risk indicators', () => {
  it('keeps missing and zero-supply utilisation unavailable rather than zero', () => {
    const missing = buildCycleRiskIndicators({ nowMs: 1_797_422_400_000 })
    assert.equal(missing.vaultUtilisationPct.value, null)
    assert.equal(missing.vaultUtilisationPct.status, 'unavailable')
    assert.equal(missing.remainingDemandUsdc.value, null)

    const emptyBook = buildCycleRiskIndicators({
      nowMs: 1_797_422_400_000,
      float: {
        atMs: 1_797_422_400_000,
        suppliedUsdc: 0,
        usedUsdc: 0,
        idleUsdc: 0,
        offeredUsdc: 0,
      },
      opportunity: { atMs: 1_797_422_400_000, demandUsdc: 2000, filledUsdc: 0 },
    })
    assert.equal(emptyBook.suppliedUsdc.value, 0)
    assert.equal(emptyBook.vaultUtilisationPct.value, null)
    assert.equal(emptyBook.remainingDemandUsdc.value, 2000)
    assert.equal(emptyBook.fillUtilisationPct.value, 0)
  })

  it('marks stale float and peg observations as stale', () => {
    const nowMs = 1_797_422_400_000
    const indicators = buildCycleRiskIndicators({
      nowMs,
      float: {
        atMs: nowMs - 46 * 60_000,
        suppliedUsdc: 10_000,
        usedUsdc: 2_500,
        idleUsdc: 7_500,
        offeredUsdc: 0,
      },
      peg: { price: 0.999, atMs: nowMs - 4 * 60 * 60_000 },
    })
    assert.equal(indicators.vaultUtilisationPct.value, 25)
    assert.equal(indicators.vaultUtilisationPct.status, 'stale')
    assert.equal(indicators.usdcPegDeviationBps.status, 'stale')
  })
})
