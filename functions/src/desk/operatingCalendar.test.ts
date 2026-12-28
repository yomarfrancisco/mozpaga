import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { payoutRulesPayload } from './corridorPayoutRead'
import { assembleOperatingCalendar, COMMITTED_HOLIDAYS } from './operatingCalendar'
import {
  assembleOperatingCalendar as assembleSrcCalendar,
  COMMITTED_HOLIDAYS as srcHolidays,
} from '../../../src/lib/desk/operatingCalendar'

describe('operating calendar', () => {
  it('publishes the committed ZA and MZ holiday lists and the live release times', () => {
    const file = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'data/holidays-za-mz.json'), 'utf8'),
    ) as { 2026: { ZA: unknown; MZ: unknown } }
    assert.deepEqual(COMMITTED_HOLIDAYS['2026']?.ZA, file['2026'].ZA)
    assert.deepEqual(COMMITTED_HOLIDAYS['2026']?.MZ, file['2026'].MZ)
    assert.deepEqual(srcHolidays, COMMITTED_HOLIDAYS)

    const out = assembleOperatingCalendar()
    assert.equal(out.status, 200)
    const rules = payoutRulesPayload()
    assert.deepEqual(out.json.releaseTimesSast, rules.releaseTimesSast)
    assert.equal(out.json.cycle, rules.cycle)
    assert.equal(out.json.landingRule, rules.landingRule)
    assert.match(String(out.json.note), /does not skip a date/)
    assert.deepEqual(assembleSrcCalendar().json, out.json)
  })

  it('filters to a published year and rejects an unpublished year', () => {
    const filtered = assembleOperatingCalendar({ year: 2026 })
    assert.equal(filtered.status, 200)
    assert.deepEqual(filtered.json.years, ['2026'])
    assert.deepEqual(assembleOperatingCalendar({ year: 2027 }), {
      status: 400,
      json: { error: 'year is not published' },
    })
  })
})
