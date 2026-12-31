/**
 * Learning-limit checkpoint for the two-clock settlement model.
 * Research only. Does not edit Version 5.5, run the simulator, or open evaluation seeds.
 *
 *   pnpm research:two-clock:limit
 *   pnpm research:two-clock:limit:smoke
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outPath = join(root, 'research', 'results', 'two-clock', 'learning-limit.json')
const smoke = process.argv.includes('--smoke')

export type Rat = { n: bigint; d: bigint }

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a
  let y = b < 0n ? -b : b
  while (y !== 0n) {
    const t = x % y
    x = y
    y = t
  }
  return x === 0n ? 1n : x
}

export function rat(n: bigint | number, d: bigint | number = 1): Rat {
  let nn = BigInt(n)
  let dd = BigInt(d)
  if (dd === 0n) throw new Error('zero denominator')
  if (dd < 0n) {
    nn = -nn
    dd = -dd
  }
  const g = gcd(nn, dd)
  return { n: nn / g, d: dd / g }
}

export function add(a: Rat, b: Rat): Rat {
  return rat(a.n * b.d + b.n * a.d, a.d * b.d)
}
export function sub(a: Rat, b: Rat): Rat {
  return rat(a.n * b.d - b.n * a.d, a.d * b.d)
}
export function mul(a: Rat, b: Rat): Rat {
  return rat(a.n * b.n, a.d * b.d)
}
export function div(a: Rat, b: Rat): Rat {
  return rat(a.n * b.d, a.d * b.n)
}
export function eq(a: Rat, b: Rat): boolean {
  return a.n === b.n && a.d === b.d
}
export function cmp(a: Rat, b: Rat): number {
  const left = a.n * b.d
  const right = b.n * a.d
  return left === right ? 0 : left < right ? -1 : 1
}
export function num(a: Rat): number {
  return Number(a.n) / Number(a.d)
}
export function show(a: Rat): string {
  return a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`
}

const ZERO = rat(0)
const ONE = rat(1)
const HALF = rat(1, 2)

type Evidence = { kind: 'lr'; value: Rat | 'inf' } | { kind: 'votes'; value: number }

type Atom = { customer: boolean; cash: boolean; p: Rat }

function outcomes(u: Rat): Atom[] {
  return [
    { customer: true, cash: true, p: u },
    { customer: true, cash: false, p: sub(HALF, u) },
    { customer: false, cash: true, p: sub(HALF, u) },
    { customer: false, cash: false, p: u },
  ]
}

function concordance(atom: Atom): boolean {
  return atom.customer === atom.cash
}

function bothEarly(atom: Atom): boolean {
  return atom.customer && atom.cash
}

export function updateLikelihood(lr: Rat | 'inf', path1: boolean, conc: boolean, a: Rat, b: Rat): Rat | 'inf' {
  const numA = path1 ? (conc ? mul(rat(2), a) : sub(ONE, mul(rat(2), a))) : conc ? mul(rat(2), b) : sub(ONE, mul(rat(2), b))
  const numB = path1 ? (conc ? mul(rat(2), b) : sub(ONE, mul(rat(2), b))) : conc ? mul(rat(2), a) : sub(ONE, mul(rat(2), a))
  if (eq(numA, ZERO) && eq(numB, ZERO)) return lr
  if (eq(numB, ZERO)) return 'inf'
  if (eq(numA, ZERO)) return ZERO
  if (lr === 'inf') return 'inf'
  if (eq(lr, ZERO)) return ZERO
  return mul(lr, div(numA, numB))
}

function preferPath1(evidence: Evidence): 'path1' | 'path2' | 'tie' {
  if (evidence.kind === 'votes') {
    if (evidence.value > 0) return 'path1'
    if (evidence.value < 0) return 'path2'
    return 'tie'
  }
  if (evidence.value === 'inf') return 'path1'
  const c = cmp(evidence.value, ONE)
  if (c > 0) return 'path1'
  if (c < 0) return 'path2'
  return 'tie'
}

function nextEvidence(evidence: Evidence, path1: boolean, conc: boolean, a: Rat, b: Rat): Evidence {
  if (evidence.kind === 'votes') {
    const vote = path1 ? (conc ? 1 : -1) : conc ? -1 : 1
    return { kind: 'votes', value: evidence.value + vote }
  }
  return { kind: 'lr', value: updateLikelihood(evidence.value, path1, conc, a, b) }
}

export function closedDeployments(v: Rat, T: number): Rat {
  let slope = ONE
  let total = ZERO
  for (let t = 0; t < T; t++) {
    total = add(total, slope)
    slope = sub(ONE, mul(sub(ONE, v), slope))
  }
  return total
}

export function learnerLoss(a: Rat, b: Rat, T: number, rule: 'bayes' | 'votes'): Rat {
  const memo = new Map<string, Rat>()
  const start: Evidence = rule === 'bayes' ? { kind: 'lr', value: ONE } : { kind: 'votes', value: 0 }

  function key(h: number, ready: boolean, evidence: Evidence): string {
    if (evidence.kind === 'votes') return `${h}|${ready ? 1 : 0}|v|${evidence.value}`
    const lr = evidence.value === 'inf' ? 'inf' : show(evidence.value)
    return `${h}|${ready ? 1 : 0}|l|${lr}`
  }

  function value(h: number, ready: boolean, evidence: Evidence): Rat {
    if (h === 0) return ZERO
    const k = key(h, ready, evidence)
    const hit = memo.get(k)
    if (hit) return hit
    let out: Rat
    if (!ready) out = value(h - 1, true, evidence)
    else {
      const choice = preferPath1(evidence)
      const paths = choice === 'tie' ? [true, false] : [choice === 'path1']
      out = ZERO
      for (const path1 of paths) {
        const u = path1 ? a : b
        let branch = ONE
        for (const atom of outcomes(u)) {
          const conc = concordance(atom)
          branch = add(branch, mul(atom.p, value(h - 1, bothEarly(atom), nextEvidence(evidence, path1, conc, a, b))))
        }
        out = add(out, div(branch, rat(paths.length)))
      }
    }
    memo.set(k, out)
    return out
  }

  return sub(closedDeployments(a, T), value(T, true, start))
}

export function beta(a: number, b: number): number {
  return Math.sqrt(4 * a * b) + Math.sqrt((1 - 2 * a) * (1 - 2 * b))
}

export function affinityAfter(a: Rat, b: Rat, deployments: number): { affinity: number; error: number } {
  type Hist = string
  function expand(path1IsA: boolean): Map<Hist, Rat> {
    let hist = new Map<Hist, Rat>([['', ONE]])
    for (let step = 0; step < deployments; step++) {
      const next = new Map<Hist, Rat>()
      for (const [h, mass] of hist) {
        let evidence: Evidence = { kind: 'lr', value: ONE }
        if (h) {
          for (const token of h.split(';')) {
            const [path, conc] = token.split(':')
            evidence = nextEvidence(evidence, path === '1', conc === 'c', a, b)
          }
        }
        const choice = preferPath1(evidence)
        const paths = choice === 'tie' ? [true, false] : [choice === 'path1']
        for (const path1 of paths) {
          const chosenIsA = path1IsA ? path1 : !path1
          const u = chosenIsA ? a : b
          const share = div(mass, rat(paths.length))
          const prefix = h ? `${h};` : ''
          for (const atom of outcomes(u)) {
            if (eq(atom.p, ZERO)) continue
            const key = `${prefix}${path1 ? '1' : '2'}:${concordance(atom) ? 'c' : 'd'}`
            next.set(key, add(next.get(key) ?? ZERO, mul(share, atom.p)))
          }
        }
      }
      hist = next
    }
    return hist
  }
  const P = expand(true)
  const Q = expand(false)
  const keys = new Set([...P.keys(), ...Q.keys()])
  let affinity = 0
  let error = 0
  for (const key of keys) {
    const p = num(P.get(key) ?? ZERO)
    const q = num(Q.get(key) ?? ZERO)
    affinity += Math.sqrt(p * q)
    error += Math.min(p, q) / 2
  }
  return { affinity, error }
}

export function symmetricLimit(a: Rat, b: Rat): { errors: Rat; limit: Rat } {
  if (!eq(add(a, b), HALF)) throw new Error('symmetric formula requires a+b=1/2')
  const gap = sub(a, b)
  const errors = div(ONE, mul(rat(8), mul(gap, gap)))
  const limit = div(ONE, mul(rat(8), mul(gap, sub(rat(2), a))))
  return { errors, limit }
}

export function expectedErrors(a: Rat, b: Rat, deployments: number): Rat {
  let states = new Map<string, { lr: Rat | 'inf'; mass: Rat }>([['1/1', { lr: ONE, mass: ONE }]])
  let errors = ZERO
  for (let k = 0; k < deployments; k++) {
    const next = new Map<string, { lr: Rat | 'inf'; mass: Rat }>()
    for (const state of states.values()) {
      const evidence: Evidence = { kind: 'lr', value: state.lr }
      const choice = preferPath1(evidence)
      if (choice === 'tie') errors = add(errors, div(state.mass, rat(2)))
      if (choice === 'path2') errors = add(errors, state.mass)
      const paths = choice === 'tie' ? [true, false] : [choice === 'path1']
      for (const path1 of paths) {
        const u = path1 ? a : b
        for (const atom of outcomes(u)) {
          if (eq(atom.p, ZERO)) continue
          const lr = updateLikelihood(state.lr, path1, concordance(atom), a, b)
          const key = lr === 'inf' ? 'inf' : show(lr)
          const mass = mul(div(state.mass, rat(paths.length)), atom.p)
          const prev = next.get(key)
          next.set(key, { lr, mass: prev ? add(prev.mass, mass) : mass })
        }
      }
    }
    states = next
  }
  return errors
}

type Policy = 'informed' | 'optimal' | 'split' | 'learner'

export function smallDesk(n: number, T: number, policy: Policy): Rat {
  const a = rat(2, 5)
  const b = rat(1, 10)
  const memo = new Map<string, Rat>()

  function lrKey(lr: Rat | 'inf'): string {
    return lr === 'inf' ? 'inf' : show(lr)
  }

  function posterior(lr: Rat | 'inf'): Rat {
    if (lr === 'inf') return ONE
    if (eq(lr, ZERO)) return ZERO
    return div(lr, add(ONE, lr))
  }

  function observe(lr: Rat | 'inf', x: number, y: number, o1: Atom, o2: Atom): Rat | 'inf' {
    let next = lr
    if (x > 0) next = updateLikelihood(next, true, concordance(o1), a, b)
    if (y > 0) next = updateLikelihood(next, false, concordance(o2), a, b)
    return next
  }

  function value(h: number, r: number, lr: Rat | 'inf'): Rat {
    if (h === 0) return ZERO
    if (r === 0) return value(h - 1, n, lr)
    const key = `${policy}|${h}|${r}|${lrKey(lr)}`
    const hit = memo.get(key)
    if (hit) return hit
    let best = ZERO
    const actions: Array<[number, number]> = []
    if (policy === 'informed') actions.push([r, 0])
    else if (policy === 'split') actions.push([Math.floor(r / 2), r - Math.floor(r / 2)])
    else if (policy === 'learner') {
      const choice = preferPath1({ kind: 'lr', value: lr })
      if (choice === 'tie') {
        const left = actionValue(h, r, lr, r, 0)
        const right = actionValue(h, r, lr, 0, r)
        best = div(add(left, right), rat(2))
        memo.set(key, best)
        return best
      }
      actions.push(choice === 'path1' ? [r, 0] : [0, r])
    } else {
      for (let x = 0; x <= r; x++) actions.push([x, r - x])
    }
    for (const [x, y] of actions) {
      const candidate = actionValue(h, r, lr, x, y)
      if (cmp(candidate, best) > 0) best = candidate
    }
    memo.set(key, best)
    return best
  }

  function actionValue(h: number, r: number, lr: Rat | 'inf', x: number, y: number): Rat {
    const deployed = rat(x + y)
    if (h === 1) return deployed
    if (policy === 'informed') {
      let ev = ZERO
      for (const left of outcomes(a)) {
        for (const right of outcomes(b)) {
          const yc = (x > 0 && left.customer ? x : 0) + (y > 0 && right.customer ? y : 0)
          const yr = (x > 0 && left.cash ? x : 0) + (y > 0 && right.cash ? y : 0)
          const nextR = n - (x + y) + Math.min(yc, yr)
          ev = add(ev, mul(mul(left.p, right.p), value(h - 1, nextR, 'inf')))
        }
      }
      return add(deployed, ev)
    }
    const p = posterior(lr)
    let ev = ZERO
    for (const path1IsA of [true, false]) {
      const pa = path1IsA ? p : sub(ONE, p)
      if (eq(pa, ZERO)) continue
      const leftLaw = outcomes(path1IsA ? a : b)
      const rightLaw = outcomes(path1IsA ? b : a)
      for (const left of leftLaw) {
        for (const right of rightLaw) {
          const yc = (x > 0 && left.customer ? x : 0) + (y > 0 && right.customer ? y : 0)
          const yr = (x > 0 && left.cash ? x : 0) + (y > 0 && right.cash ? y : 0)
          const nextR = n - (x + y) + Math.min(yc, yr)
          const nextLr = x + y === 0 ? lr : observe(lr, x, y, left, right)
          ev = add(ev, mul(mul(pa, mul(left.p, right.p)), value(h - 1, nextR, nextLr)))
        }
      }
    }
    return add(deployed, ev)
  }

  return value(T, n, ONE)
}

function row(a: Rat, b: Rat, T: number) {
  const bayes = learnerLoss(a, b, T, 'bayes')
  const votes = learnerLoss(a, b, T, 'votes')
  return { T, bayes: show(bayes), votes: show(votes), bayesDecimal: num(bayes), votesDecimal: num(votes) }
}

export function buildReport(smokeMode: boolean) {
  const laws = [
    { name: '40/10', a: rat(2, 5), b: rat(1, 10) },
    { name: '45/20', a: rat(9, 20), b: rat(1, 5) },
    { name: '45/5', a: rat(9, 20), b: rat(1, 20) },
    { name: '50/0', a: rat(1, 2), b: rat(0) },
    { name: '35/20', a: rat(7, 20), b: rat(1, 5) },
  ]
  const horizons = smokeMode ? [2, 8, 40] : [2, 8, 40, 120]
  const losses = laws.map((law) => ({
    law: law.name,
    rows: horizons.map((T) => row(law.a, law.b, T)),
  }))

  const affinity = [rat(2, 5), rat(9, 20)].map((a, index) => {
    const b = index === 0 ? rat(1, 10) : rat(1, 5)
    return {
      law: index === 0 ? '40/10' : '45/20',
      beta: beta(num(a), num(b)),
      checks: [0, 1, 2, 3, 4].map((k) => {
        const got = affinityAfter(a, b, k)
        return { k, affinity: got.affinity, betaPower: beta(num(a), num(b)) ** k, error: got.error }
      }),
    }
  })

  const symmetric = [rat(7, 20), rat(2, 5), rat(9, 20), rat(1, 2)].map((a) => {
    const b = sub(HALF, a)
    const formula = symmetricLimit(a, b)
    return { a: show(a), b: show(b), errors: show(formula.errors), limit: show(formula.limit) }
  })

  const limitCheckT = smokeMode ? 40 : 200
  const longLoss = learnerLoss(rat(2, 5), rat(1, 10), limitCheckT, 'bayes')
  const comparisonHorizons = smokeMode ? [12] : [12, 24, 40]
  const n2 = comparisonHorizons.map((T) => {
    const informed = smallDesk(2, T, 'informed')
    const optimal = smallDesk(2, T, 'optimal')
    const split = smallDesk(2, T, 'split')
    const learner = smallDesk(2, T, 'learner')
    return {
      n: 2,
      T,
      informed: show(informed),
      optimal: show(optimal),
      split: show(split),
      learner: show(learner),
      gapsPerUnit: {
        optimal: num(div(sub(informed, optimal), rat(2))),
        learner: num(div(sub(informed, learner), rat(2))),
        split: num(div(sub(informed, split), rat(2))),
      },
    }
  })
  const n1T = smokeMode ? 12 : 20
  const n1Learner = smallDesk(1, n1T, 'learner')
  const n1Optimal = smallDesk(1, n1T, 'optimal')

  return {
    baseline: {
      manuscript: 'Two Clocks, One Float, Version 5.5',
      pdfSha256: '32d56d2aaf5eb4435ef5e031e7389a210c7eed9f209229f5b4e6b2ecb7a31d1a',
      researchParent: 'a2fe90d96014c6ec3f49b2687110c1e652590673',
    },
    proved: {
      affinityBound: 'After k adaptive deployments the history affinity equals beta^k, and the posterior learner error is at most beta^k/2.',
      regretBound: 'The Version 5.5 bound (a-b)n/(2(1-beta)) remains valid on the stated domain once the independence sentence is replaced.',
      fortyTenLimit: '25/96',
      symmetricLimit: 'If a+b=1/2 and a-b>c, the concentrating posterior learner has limiting regret 1/[8(a-b)(2-a)] per unit of cash.',
      asymmetricLimitExists: 'The limit exists and equals (a-b)/(2-a) times the expected lifetime number of incorrect deployments. No closed form is claimed.',
    },
    losses,
    affinity,
    symmetric,
    fortyTen: {
      errors: '25/18',
      slope: '5/8',
      limit: '25/96',
      horizon: limitCheckT,
      loss: show(longLoss),
      lossDecimal: num(longLoss),
      gapToLimit: num(sub(rat(25, 96), longLoss)),
    },
    asymmetricNumerical: smokeMode
      ? []
      : [
          { law: '45/20', deployments: 80, errors: num(expectedErrors(rat(9, 20), rat(1, 5), 80)) },
          { law: '35/20', deployments: 80, errors: num(expectedErrors(rat(7, 20), rat(1, 5), 80)) },
        ],
    comparison: {
      n1: { T: n1T, learner: show(n1Learner), optimal: show(n1Optimal), equal: eq(n1Learner, n1Optimal) },
      n2,
    },
  }
}

function main() {
  const report = buildReport(smoke)
  mkdirSync(dirname(outPath), { recursive: true })
  const target = smoke ? outPath.replace('learning-limit.json', 'learning-limit-smoke.json') : outPath
  writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`)
  const row4010 = report.losses[0].rows.find((item) => item.T === (smoke ? 40 : 120))
  const row4520 = report.losses[1].rows.find((item) => item.T === (smoke ? 40 : 120))
  console.log(`40/10 T=${row4010?.T} bayes ${row4010?.bayesDecimal} votes ${row4010?.votesDecimal}`)
  console.log(`45/20 T=${row4520?.T} bayes ${row4520?.bayesDecimal} votes ${row4520?.votesDecimal}`)
  console.log(`40/10 horizon ${report.fortyTen.horizon} loss ${report.fortyTen.lossDecimal} gap ${report.fortyTen.gapToLimit}`)
  console.log(`n=1 learner equals optimal: ${report.comparison.n1.equal}`)
  console.log(`wrote ${target}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
