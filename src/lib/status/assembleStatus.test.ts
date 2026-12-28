import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { publicStatusPayload, type StatusReport } from './assembleStatus'

describe('public status payload', () => {
  it('exposes component state without internal diagnostics', () => {
    const report: StatusReport = {
      ok: true,
      service: 'paga',
      checkedAtMs: 1,
      overall: 'unknown',
      components: [
        {
          id: 'settlement',
          name: 'Settlement processing engine',
          state: 'unknown',
          checkedAtMs: 1,
          evidence: 'No settlement-engine heartbeat is available yet.',
        },
      ],
      history: [],
      notes: ['Historical measurement begins when snapshots are first stored.'],
    }
    const payload = publicStatusPayload(report)
    assert.equal(payload.overall, 'unknown')
    assert.equal(JSON.stringify(payload).includes('userId'), false)
    assert.equal(payload.history.length, 0)
  })
})
