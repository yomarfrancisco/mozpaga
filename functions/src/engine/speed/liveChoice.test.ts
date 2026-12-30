import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { EFT_ROUTES, selectEftRoute } from '../../treasury/eftRouteCatalog'
import { chooseEftRouteBySpeed, liveSpeedEnabled, SPEED_SWITCH } from './liveChoice'
import { WIDE_SPEED_PRIOR } from './learn'

describe('live EFT speed choice', () => {
  it('is switched on for live bank-transfer routing', () => {
    assert.equal(SPEED_SWITCH.enabled, true)
    assert.equal(SPEED_SWITCH.mode, 'live')
    assert.equal(liveSpeedEnabled(), true)
  })

  it('keeps the weekday route until one bank has a learned speed that still meets 18 hours', () => {
    const clockMs = Date.parse('2026-12-30T08:00:00.000Z')
    const weekday = selectEftRoute(clockMs)
    const unseen = chooseEftRouteBySpeed({
      clockMs,
      amountZar: 8000,
      learned: [],
    })
    assert.equal(unseen.route.key, weekday.key)
    assert.equal(unseen.usedSpeed, false)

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
    const chosen = chooseEftRouteBySpeed({
      clockMs,
      amountZar: 8000,
      learned,
    })
    assert.equal(chosen.route.key, fast.key)
    assert.equal(chosen.usedSpeed, true)
    assert.equal(chosen.guessed, false)
  })

  it('does not pick a learned bank that is unlikely to finish inside 18 hours', () => {
    const clockMs = Date.parse('2026-12-30T08:00:00.000Z')
    const slow = EFT_ROUTES[0]!
    const learned = [
      {
        pathId: slow.key,
        meanHours: 22,
        sdHours: 1,
        meanCapacityZar: 20000,
        sdCapacityZar: 1000,
        sampleCount: 3,
        waitingCount: 0,
      },
    ]
    const chosen = chooseEftRouteBySpeed({
      clockMs,
      amountZar: 8000,
      learned,
    })
    assert.notEqual(chosen.route.key, slow.key)
  })
})
