import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..', '..')

describe('two-clock version 6.1 checkpoint', () => {
  it('reproduces the dependent-path tie, the recycling counterexample and the smoke certificate', () => {
    const result = spawnSync('python3', ['research/scripts/two-clock-v61.py', '--smoke'], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.equal(result.status, 0, result.stderr || result.stdout)

    const dependent = JSON.parse(readFileSync(join(root, 'research/results/two-clock/v61/dependent-smoke.json'), 'utf8'))
    assert.equal(dependent.formula_failures, 0)
    assert.equal(dependent.tie.shortfall_40, '0')
    assert.equal(dependent.tie.shortfall_50, '0')
    assert.equal(dependent.tie.complete_informed_interval, '[25,50]')
    assert.equal(dependent.claude_script_supplied, false)

    const longrun = JSON.parse(readFileSync(join(root, 'research/results/two-clock/v61/longrun-smoke.json'), 'utf8'))
    assert.equal(longrun.three_window.opening_value, '667/100')
    assert.equal(longrun.three_window.split_last_two_windows, '99/25')
    assert.equal(longrun.three_window.concentrate_last_two_windows, '39/10')
    assert.equal(longrun.three_window.repeated_current_rule, '16629/2500')
    assert.equal(longrun.state_reduction[0].pair, longrun.state_reduction[0].smaller_balance)

    const certificate = JSON.parse(readFileSync(join(root, 'research/results/two-clock/v61/certificate-smoke.json'), 'utf8'))
    assert.equal(certificate.contraction, '71/100')
    assert.equal(certificate.certificates[0].midpoint.half_inside_knot_range, true)
  })
})
