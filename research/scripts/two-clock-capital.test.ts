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

describe('two-clock capital equivalence', () => {
  it('checks the two-window float identities and the 40/10 capital examples', () => {
    run('research/scripts/two-clock-capital.py')
    const report = JSON.parse(readFileSync(join(root, 'research/results/two-clock/capital/two-window-smoke.json'), 'utf8'))
    assert.equal(report.baseline.parentCommit, '9263c6cb5c50106d1b3746f0a8bd548c415742ef')
    assert.equal(report.capital_examples_40_10.Q_1_40.K_U, '49/38')
    assert.equal(report.capital_examples_40_10.Q_1_29.K_I, '109/120')
    assert.equal(report.capital_examples_40_10.VI_balance, '7/5')
    assert.equal(report.capital_examples_40_10.VU_balance, '129/100')
    assert.equal(report.exact_capital['40/10'].max_absolute.delta_K, '11/38')
    assert.equal(report.exact_capital['30/20'].max_absolute.delta_K, '5/96')
    assert.equal(report.relative_maximisers_grid['40/10'].G.value, '11/100')
    assert.deepEqual(report.relative_maximisers_grid['30/20'].G['K_over_H'], ['4/3'])
  })

  it('solves the small integer recycling desks', () => {
    run('research/scripts/two-clock-capital-recycle.py')
    const report = JSON.parse(readFileSync(join(root, 'research/results/two-clock/capital/recycle-smoke.json'), 'utf8'))
    const balanced = report.rows.find((row: { law: string; K: number; H: number; T: number }) => row.law === '40/10' && row.K === 2 && row.H === 2 && row.T === 2)
    assert.equal(balanced.premium, '11/50')
    assert.equal(balanced.myopic_matches_optimal, true)
    const surplus = report.rows.find((row: { law: string; K: number; H: number; T: number }) => row.law === '40/10' && row.K === 3 && row.H === 2 && row.T === 2)
    assert.equal(surplus.premium, '0')
  })
})
