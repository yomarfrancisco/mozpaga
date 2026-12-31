import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { defaultBeliefConfig, filterCapacityBelief, type PathSpec } from '../belief/capacityBelief'
import { allocateObligation, type RouterPath } from './correlatedRouter'
import {
  HYBRID_SHADOW_SWITCH,
  clearHybridShadowLog,
  readHybridShadowLog,
  readHybridShadowStats,
  runHybridShadow,
  setHybridShadowSwitchForResearch,
  withHybridShadow,
} from './hybridShadow'

const specs: PathSpec[] = [
  { id: 'bank-a', groupId: 'bank-a', mu: Math.log(80), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.24] },
  { id: 'bank-b', groupId: 'bank-b', mu: Math.log(70), rho: 0.85, sigma: 0.06, zeta: [0, -0.1, -0.22] },
]
const paths: RouterPath[] = specs.map((spec) => ({
  id: spec.id,
  accountId: 'zar',
  currency: 'ZAR',
  capGroup: spec.id,
  fee: 0,
}))

afterEach(() => {
  setHybridShadowSwitchForResearch({ enabled: false, kill: true, maxPaths: 8, maxMs: 750, maxParticles: 120 })
  clearHybridShadowLog()
})

describe('hybrid shadow isolation', () => {
  it('records a hybrid decision from a frozen snapshot without changing the live result', () => {
    setHybridShadowSwitchForResearch({ enabled: true, kill: false })
    clearHybridShadowLog()
    const belief = filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(3), particleCount: 40 })
    const live = allocateObligation({
      obligation: 22,
      paths,
      freeByAccount: { zar: 22 },
      caps: { 'bank-a': 22, 'bank-b': 22 },
      belief,
      pathSpecs: specs,
      grid: 5,
      rng: () => 0.2,
    })
    const wrapped = withHybridShadow(() => live, {
      capturedAt: '2026-12-13T09:00:00.000Z',
      obligation: 22,
      paths,
      freeByAccount: { zar: 22 },
      caps: { 'bank-a': 22, 'bank-b': 22 },
      belief,
      pathSpecs: specs,
      grid: 5,
      liveAmounts: live.amounts,
    })
    assert.equal(wrapped, live)
    const log = readHybridShadowLog()
    assert.equal(log.length, 1)
    assert.equal(log[0]!.ok, true)
    assert.ok(log[0]!.hybrid)
    assert.equal(log[0]!.snapshot.capturedAt, '2026-12-13T09:00:00.000Z')
    assert.equal(live.certificate.version, 1)
    assert.equal(typeof live.optimalityGap, 'number')
    assert.ok(log[0]!.certificateKind === 'restricted-candidate-set' || log[0]!.certificateKind === 'unavailable')
  })

  it('keeps a shadow failure from affecting the live return value', () => {
    setHybridShadowSwitchForResearch({ enabled: true, kill: false })
    clearHybridShadowLog()
    const live = { assigned: 11 }
    const result = withHybridShadow(() => live, {
      capturedAt: '2026-12-13T09:00:00.000Z',
      obligation: 22,
      paths: null as unknown as RouterPath[],
      freeByAccount: { zar: 22 },
      caps: {},
      belief: null as never,
      pathSpecs: [],
      grid: 5,
      liveAmounts: [],
    })
    assert.equal(result.assigned, 11)
    const failed = runHybridShadow({
      capturedAt: '2026-12-13T09:00:00.000Z',
      obligation: 22,
      paths: null as unknown as RouterPath[],
      freeByAccount: { zar: 22 },
      caps: {},
      belief: null as never,
      pathSpecs: [],
      grid: 5,
      liveAmounts: [],
    })
    assert.equal(failed.ok, false)
    assert.equal(failed.certificateKind, 'unavailable')
    assert.equal(live.assigned, 11)
  })

  it('keeps the kill switch closed by default and records an explicit unavailable certificate', () => {
    assert.equal(HYBRID_SHADOW_SWITCH.enabled, false)
    assert.equal(HYBRID_SHADOW_SWITCH.kill, true)
    const live = { assigned: 7 }
    const wrapped = withHybridShadow(() => live, {
      capturedAt: '2026-12-13T09:00:00.000Z',
      obligation: 22,
      paths,
      freeByAccount: { zar: 22 },
      caps: { 'bank-a': 22, 'bank-b': 22 },
      belief: filterCapacityBelief(specs, [], 0, { ...defaultBeliefConfig(3), particleCount: 8 }),
      pathSpecs: specs,
      grid: 5,
      liveAmounts: [],
    })
    assert.equal(wrapped.assigned, 7)
    const log = readHybridShadowLog()
    assert.equal(log[0]!.ok, false)
    assert.equal(log[0]!.error, 'shadow-disabled')
    assert.equal(log[0]!.certificateKind, 'unavailable')
    assert.equal(readHybridShadowStats().killed, 1)
  })
})
