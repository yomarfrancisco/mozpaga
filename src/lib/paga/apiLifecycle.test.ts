import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEPRECATION_NOTICE_DAYS,
  REGISTERED_DEPRECATIONS,
  calendarDaysBetween,
  deprecationHeaders,
  noticePeriodSatisfied,
} from './apiLifecycle'
import {
  REGISTERED_DEPRECATIONS as functionsDeprecations,
  deprecationHeaders as functionsHeaders,
} from '../../../functions/src/paga/apiLifecycle'

describe('API deprecation policy', () => {
  it('publishes a 90-calendar-day notice period and no fictional sunset', () => {
    assert.equal(DEPRECATION_NOTICE_DAYS, 90)
    assert.deepEqual(REGISTERED_DEPRECATIONS, [])
    assert.deepEqual(functionsDeprecations, [])
    assert.deepEqual(deprecationHeaders('POST /api/desk/get_payments'), {})
    assert.deepEqual(functionsHeaders('POST /api/desk/split_payout'), {})
  })

  it('requires 90 calendar days unless an allowed exception is recorded', () => {
    assert.equal(calendarDaysBetween('2026-01-01', '2026-04-01'), 90)
    assert.equal(
      noticePeriodSatisfied({
        id: 'example',
        surfaces: ['POST /example'],
        announcedOn: '2026-01-01',
        sunsetOn: '2026-04-01',
        replacement: null,
        migrationUrl: 'https://docs.mozpaga.xyz/errors-and-ops',
        exception: null,
      }),
      true,
    )
    assert.equal(
      noticePeriodSatisfied({
        id: 'short',
        surfaces: ['POST /example'],
        announcedOn: '2026-01-01',
        sunsetOn: '2026-03-01',
        replacement: null,
        migrationUrl: 'https://docs.mozpaga.xyz/errors-and-ops',
        exception: null,
      }),
      false,
    )
    assert.equal(
      noticePeriodSatisfied({
        id: 'security',
        surfaces: ['POST /example'],
        announcedOn: '2026-01-01',
        sunsetOn: '2026-01-02',
        replacement: null,
        migrationUrl: 'https://docs.mozpaga.xyz/errors-and-ops',
        exception: 'security',
      }),
      true,
    )
  })
})
