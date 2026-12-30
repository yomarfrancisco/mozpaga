import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { LIVE_SAC_WEIGHTS } from '../control/sacLiveWeights'
import { SPEED_SAC_WEIGHTS } from '../control/sacSpeedWeights'
import { CONTROLLER_SWITCH } from '../control/shadowLog'

describe('speed shadow', () => {
  it('keeps card routing on the live controller and uses speed for bank transfers', () => {
    assert.equal(LIVE_SAC_WEIGHTS.version, 'sac-live-3')
    assert.equal(SPEED_SAC_WEIGHTS.version, 'sac-shadow-speed-1')
    assert.equal(CONTROLLER_SWITCH.mode, 'live')
    const live = readFileSync(join(__dirname, '../liveEngine.ts'), 'utf8')
    assert.doesNotMatch(live, /SPEED_SAC_WEIGHTS|recordSpeedShadow|speedShadowDecisions/)
    const residual = readFileSync(join(__dirname, '../../treasury/residualEftBankEmail.ts'), 'utf8')
    assert.match(residual, /Payment reference: \$\{params\.invoiceNumber\}/)
    assert.match(residual, /ygor@brics\.ninja/)
    assert.match(residual, /chooseLiveEftRoute/)
    const liveRouter = readFileSync(join(__dirname, '../liveEngine.ts'), 'utf8')
    assert.doesNotMatch(liveRouter, /speedGate|speedBeliefs|learnRouteSpeeds/)
    const liveChoice = readFileSync(join(__dirname, './liveChoice.ts'), 'utf8')
    assert.match(liveChoice, /mode: 'live'/)
    const shadow = readFileSync(join(__dirname, './shadow.ts'), 'utf8')
    assert.match(shadow, /predictionRef\.create/)
    assert.doesNotMatch(shadow, /predictionRef\.(set|update)/)
    assert.match(shadow, /if \(!existing\.exists\) return/)
  })
})
