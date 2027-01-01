import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = join(__dirname, '..', '..')

describe('two-clock Version 5.7 consolidation', () => {
  it('reproduces the asymmetric counterexample, switching boundaries, and finite history premiums', () => {
    const run = spawnSync('python3', ['research/scripts/two-clock-v57.py', '--smoke'], {
      cwd: root,
      encoding: 'utf8',
    })
    assert.equal(run.status, 0, run.stderr || run.stdout)
    const report = JSON.parse(readFileSync(join(root, 'research/results/two-clock/v57-smoke.json'), 'utf8'))
    assert.equal(report.counterexample['1/10'].premium, '87/2000')
    assert.equal(report.counterexample['9/10'].premium, '2987/80000')
    assert.equal(report.counterexample['1/10'].histories[0].posterior, '157/210')
    assert.equal(report.counterexample['9/10'].histories[0].posterior, '693/1490')
    assert.equal(report.breadth.one_path, '209/650')
    assert.equal(report.breadth.two_paths, '209/586')
    assert.equal(report.breadth.perfect_previous_assignment, '11/30')
    assert.equal(report.breadth.lambda_one_third_two_path_one_event, '7/2500')
    assert.equal(report.table4.finite_rows[2].exact.h1, '4/125')
    assert.equal(report.table4.finite_rows[2].exact.h8, '169730471/3906250000')
    assert.equal(report.table4.finite_rows[4].exact.h2, '29/12500')
  })

  it('keeps unlimited-history figures labelled as numerical estimates', () => {
    const report = JSON.parse(readFileSync(join(root, 'research/results/two-clock/v57.json'), 'utf8'))
    assert.equal(report.table4.numerical['0.1'].premium.toFixed(6), '0.043458')
    assert.equal(report.table4.numerical['0.1'].head_start.toFixed(4), '0.0610')
    assert.ok(report.table4.persistent_head_start_interval[0] < 0.35)
    assert.ok(report.table4.persistent_head_start_interval[1] > 0.35)
    assert.match(report.classification.theorem3c, /False/)
  })

  it('keeps the two-unit limiting regret distinct from finite-horizon scans', () => {
    const two = JSON.parse(readFileSync(join(root, 'research/results/two-clock/two-unit.json'), 'utf8'))
    assert.equal(two.values.limitingRegretPerUnit, '3255/4064 - 1925/12192*sqrt(17)')
    assert.match(two.proved.finiteHorizonOptimality, /Not claimed/)
  })
})
