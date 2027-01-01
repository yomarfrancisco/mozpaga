import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..', '..')

function run(script: string) {
  const result = spawnSync('python3', [script, '--smoke'], { cwd: root, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr || result.stdout)
}

describe('two-clock Version 5.8 verification', () => {
  it('checks the generalised identity, breadth certificate, and shock shares', () => {
    run('research/scripts/two-clock-v58.py')
    const report = JSON.parse(readFileSync(join(root, 'research/results/two-clock/v58-smoke.json'), 'utf8'))
    assert.equal(report.baseline.parentCommit, 'f9f701f9382e761798e5ab45532093e936d57905')
    assert.equal(report.theorem1.identical_marginals_required, false)
    assert.equal(report.breadth.points['87/1000'].both_once, '2357/50000')
    assert.equal(report.breadth.exact_crossover_located, false)
    assert.equal(report.shocks.common_even_share, '11/100')
    assert.equal(report.asymmetricHistory['lambda_0.1'], '87/2000')
    assert.equal(report.asymmetricHistory['lambda_0.9'], '2987/80000')
  })

  it('checks the generalised allocation rule and sharp complementarity bounds', () => {
    run('research/scripts/two-clock-v58-general.py')
    const report = JSON.parse(readFileSync(join(root, 'research/results/two-clock/v58-general-smoke.json'), 'utf8'))
    assert.equal(report.premium_requires_common_c_under_exchange, true)
    assert.equal(report.general_c_bounds.upper.attained, true)
    assert.equal(report.general_c_bounds.lower.attained, true)
    assert.deepEqual(report.equality.even, [2, 3, 4])
    assert.deepEqual(report.equality.odd, [3, 4, 5])
  })

  it('reproduces the two-unit and three-unit limiting regrets with idling allowed', () => {
    run('research/scripts/two-clock-v58-desk.py')
    const report = JSON.parse(readFileSync(join(root, 'research/results/two-clock/v58-desk-smoke.json'), 'utf8'))
    const byCapacity = Object.fromEntries(report.rows.map((row: { capacity: number }) => [row.capacity, row]))
    assert.ok(Math.abs(byCapacity[2].regret_per_unit - 0.14993616) < 1e-8)
    assert.ok(Math.abs(byCapacity[3].regret_per_unit - 0.152364) < 1e-6)
    assert.equal(byCapacity[3].displayed_actions['0'], '1:2')
    assert.equal(byCapacity[2].idling_changes_value, false)
    assert.equal(report.mixture.both_paths_both_early, '1/25')
    assert.equal(report.precision.residual_is_not_an_error_bound, true)
  })
})
