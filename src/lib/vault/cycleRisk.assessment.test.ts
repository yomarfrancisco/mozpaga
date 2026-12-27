import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildCycleRiskModel, cycleRiskWirePayload } from './cycleRisk'

describe('cycle risk assessment', () => {
  it('exposes unassessed risk on the app model and wire payload', () => {
    const model = buildCycleRiskModel({ nowMs: 1_797_422_400_000, cycleHints: [] })
    assert.equal(model.assessment.empirical, false)
    assert.equal(model.assessment.status, 'unassessed')
    assert.equal(model.assessment.sources.risk, 'unavailable')
    assert.equal(model.risk, null)
    assert.equal(model.level, 'unassessed')
    assert.equal(model.levelLabel, 'Unassessed')
    assert.equal(model.cycles.length, 0)
    const wire = cycleRiskWirePayload(model)
    assert.equal(wire.assessment.empirical, false)
    assert.equal(wire.risk, null)
    assert.equal(wire.level, 'unassessed')
    assert.ok(wire.indicators)
  })
})
