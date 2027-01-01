/**
 * Exact two-unit checkpoint for the persistent 40/10 settlement desk.
 * Research only. Does not edit Version 5.5, run the simulator, or open evaluation seeds.
 *
 *   pnpm research:two-clock:two-unit
 *   pnpm research:two-clock:two-unit:smoke
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outPath = join(root, 'research', 'results', 'two-clock', 'two-unit.json')
const smoke = process.argv.includes('--smoke')

export type Rat = { n: bigint; d: bigint }
export type Surd = { a: Rat; b: Rat }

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
const A = rat(2, 5)
const B = rat(1, 10)

export function surd(a: Rat | number, b: Rat | number = 0): Surd {
  return { a: typeof a === 'number' ? rat(a) : a, b: typeof b === 'number' ? rat(b) : b }
}

export function sadd(x: Surd, y: Surd): Surd {
  return { a: add(x.a, y.a), b: add(x.b, y.b) }
}
export function ssub(x: Surd, y: Surd): Surd {
  return { a: sub(x.a, y.a), b: sub(x.b, y.b) }
}
export function smul(x: Surd, y: Surd): Surd {
  return {
    a: add(mul(x.a, y.a), mul(rat(17), mul(x.b, y.b))),
    b: add(mul(x.a, y.b), mul(x.b, y.a)),
  }
}
export function sdiv(x: Surd, y: Surd): Surd {
  const den = sub(mul(y.a, y.a), mul(rat(17), mul(y.b, y.b)))
  return {
    a: div(sub(mul(x.a, y.a), mul(rat(17), mul(x.b, y.b))), den),
    b: div(sub(mul(x.b, y.a), mul(x.a, y.b)), den),
  }
}
export function sscale(x: Surd, k: Rat): Surd {
  return { a: mul(x.a, k), b: mul(x.b, k) }
}
export function spow(base: Surd, exp: number): Surd {
  let out = surd(1)
  let cur = base
  let n = exp
  while (n > 0) {
    if (n & 1) out = smul(out, cur)
    cur = smul(cur, cur)
    n >>= 1
  }
  return out
}
export function seq(x: Surd, y: Surd): boolean {
  return eq(x.a, y.a) && eq(x.b, y.b)
}
export function scmp(x: Surd, y: Surd): number {
  const d = ssub(x, y)
  if (eq(d.b, ZERO)) return cmp(d.a, ZERO)
  if (eq(d.a, ZERO)) return cmp(d.b, ZERO)
  if (cmp(d.a, ZERO) > 0 && cmp(d.b, ZERO) > 0) return 1
  if (cmp(d.a, ZERO) < 0 && cmp(d.b, ZERO) < 0) return -1
  const left = mul(d.a, d.a)
  const right = mul(rat(17), mul(d.b, d.b))
  const order = cmp(left, right)
  if (order === 0) return 0
  if (cmp(d.a, ZERO) > 0) return order
  return -order
}
export function snum(x: Surd): number {
  return num(x.a) + num(x.b) * Math.sqrt(17)
}
export function sshow(x: Surd): string {
  if (eq(x.b, ZERO)) return show(x.a)
  const imag = eq(x.b, ONE) ? 'sqrt(17)' : eq(x.b, rat(-1)) ? '-sqrt(17)' : `${show(x.b)}*sqrt(17)`
  if (eq(x.a, ZERO)) return imag
  const sign = cmp(x.b, ZERO) < 0 ? ' - ' : ' + '
  const mag = cmp(x.b, ZERO) < 0 ? { n: -x.b.n, d: x.b.d } : x.b
  const body = eq(mag, ONE) ? 'sqrt(17)' : `${show(mag)}*sqrt(17)`
  return `${show(x.a)}${sign}${body}`
}

export const X = surd(rat(1953, 381), rat(-385, 381))
export const Y = surd(rat(703, 1016), rat(-175, 1016))
export const RHO = surd(5, -1)
export const LIMIT = surd(rat(9765, 12192), rat(-1925, 12192))

export function Fk(k: number): Surd {
  return sadd(X, surd(Math.abs(k)))
}
export function Dk(k: number): Surd {
  return sadd(surd(3), smul(ssub(Y, surd(3)), spow(RHO, Math.abs(k))))
}
export function Gk(k: number): Surd {
  return ssub(Fk(k), Dk(k))
}
export function J(r: number, k: number): Surd {
  const z = rat(1 + 4 ** Math.abs(k))
  const numerator = r === 1 ? Gk(k) : Fk(k)
  return sscale(numerator, div(ONE, z))
}

type Outcome = { customer: boolean; cash: boolean }
type Atom = { outcome: Outcome; p: Rat }

function atoms(u: Rat): Atom[] {
  return [
    { outcome: { customer: true, cash: true }, p: u },
    { outcome: { customer: true, cash: false }, p: sub(HALF, u) },
    { outcome: { customer: false, cash: true }, p: sub(HALF, u) },
    { outcome: { customer: false, cash: false }, p: u },
  ]
}

function posteriorPath1(k: number): Rat {
  const w = rat(4) 
  let odds = ONE
  const steps = Math.abs(k)
  for (let i = 0; i < steps; i++) odds = mul(odds, w)
  const p = div(odds, add(ONE, odds))
  return k >= 0 ? p : sub(ONE, p)
}

export type Joint = { o1: Outcome | null; o2: Outcome | null; w: Rat }

export function joint(x: number, y: number, k: number): Joint[] {
  const p = posteriorPath1(k)
  const grouped = new Map<string, Joint>()
  for (const path1A of [true, false]) {
    const pa = path1A ? p : sub(ONE, p)
    if (eq(pa, ZERO)) continue
    const left = x ? atoms(path1A ? A : B) : [{ outcome: null, p: ONE }]
    const right = y ? atoms(path1A ? B : A) : [{ outcome: null, p: ONE }]
    for (const first of left) {
      for (const second of right) {
        const key = `${first.outcome ? `${Number(first.outcome.customer)}${Number(first.outcome.cash)}` : 'n'}|${second.outcome ? `${Number(second.outcome.customer)}${Number(second.outcome.cash)}` : 'n'}`
        const w = mul(pa, mul(first.p, second.p))
        const prev = grouped.get(key)
        grouped.set(key, {
          o1: first.outcome,
          o2: second.outcome,
          w: prev ? add(prev.w, w) : w,
        })
      }
    }
  }
  const rows = [...grouped.values()]
  const mass = rows.reduce((sum, row) => add(sum, row.w), ZERO)
  if (!eq(mass, ONE)) throw new Error(`joint mass ${show(mass)}`)
  return rows
}

export function updateK(k: number, path1: boolean, outcome: Outcome): number {
  const conc = outcome.customer === outcome.cash
  if (path1) return k + (conc ? 1 : -1)
  return k + (conc ? -1 : 1)
}

export function earlyCounts(x: number, y: number, o1: Outcome | null, o2: Outcome | null): { customer: number; cash: number } {
  const customer = (x > 0 && o1?.customer ? x : 0) + (y > 0 && o2?.customer ? y : 0)
  const cash = (x > 0 && o1?.cash ? x : 0) + (y > 0 && o2?.cash ? y : 0)
  return { customer, cash }
}

export function expectedY(x: number, y: number, k: number): Rat {
  let total = ZERO
  for (const row of joint(x, y, k)) {
    const counts = earlyCounts(x, y, row.o1, row.o2)
    total = add(total, mul(row.w, rat(Math.min(counts.customer, counts.cash))))
  }
  return total
}

export function stageCost(r: number, x: number, y: number, k: number): Rat {
  const m = x + y
  return add(rat(r - m), sub(mul(A, rat(m)), expectedY(x, y, k)))
}

export function explicitStep(
  cash: number,
  expo: number,
  arrCash: number,
  arrExpo: number,
  x: number,
  y: number,
  o1: Outcome | null,
  o2: Outcome | null,
) {
  const m = x + y
  if (m > cash || m > expo) throw new Error('infeasible deployment')
  const counts = earlyCounts(x, y, o1, o2)
  return {
    cash: cash - m + counts.cash + arrCash,
    expo: expo - m + counts.customer + arrExpo,
    arrCash: m - counts.cash,
    arrExpo: m - counts.customer,
  }
}

export function prescribed(r: number, k: number): Array<[number, number]> {
  if (r === 0) return [[0, 0]]
  if (r === 1) return k === 0 ? [[1, 0], [0, 1]] : k > 0 ? [[1, 0]] : [[0, 1]]
  if (k === 0) return [[1, 1]]
  return k > 0 ? [[2, 0]] : [[0, 2]]
}

function sameActions(left: Array<[number, number]>, right: Array<[number, number]>): boolean {
  const key = (rows: Array<[number, number]>) => rows.map((row) => row.join(',')).sort().join('|')
  return key(left) === key(right)
}

export function actionValue(cash: number, expo: number, k: number, x: number, y: number): Surd {
  const r = Math.min(cash, expo)
  let total = surd(stageCost(r, x, y, k))
  const arrCash = 2 - cash
  const arrExpo = 2 - expo
  for (const row of joint(x, y, k)) {
    const next = explicitStep(cash, expo, arrCash, arrExpo, x, y, row.o1, row.o2)
    let k2 = k
    if (x > 0 && row.o1) k2 = updateK(k2, true, row.o1)
    if (y > 0 && row.o2) k2 = updateK(k2, false, row.o2)
    total = sadd(total, sscale(J(Math.min(next.cash, next.expo), k2), row.w))
  }
  return total
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message)
}

export function boundaryProbabilities() {
  let full0 = ZERO
  let one0 = ZERO
  let full2 = ZERO
  let one2 = ZERO
  let bothConc = ZERO
  let bothEarly = ZERO
  let predictiveConc = ONE
  let predictiveEarly = ONE
  const pathConc = new Map<number, Rat>()
  for (const path1 of [true, false]) {
    const p = posteriorPath1(0)
    let conc = ZERO
    let early = ZERO
    for (const path1A of [true, false]) {
      const pa = path1A ? p : sub(ONE, p)
      const law = atoms(path1 ? (path1A ? A : B) : path1A ? B : A)
      for (const atom of law) {
        if (atom.outcome.customer === atom.outcome.cash) conc = add(conc, mul(pa, atom.p))
        if (atom.outcome.customer && atom.outcome.cash) early = add(early, mul(pa, atom.p))
      }
    }
    pathConc.set(path1 ? 1 : 0, conc)
    predictiveConc = mul(predictiveConc, conc)
    predictiveEarly = mul(predictiveEarly, early)
  }
  for (const row of joint(1, 1, 0)) {
    if (!row.o1 || !row.o2) throw new Error('split outcome missing')
    if (row.o1.customer === row.o1.cash && row.o2.customer === row.o2.cash) bothConc = add(bothConc, row.w)
    if (row.o1.customer && row.o1.cash && row.o2.customer && row.o2.cash) bothEarly = add(bothEarly, row.w)
    const counts = earlyCounts(1, 1, row.o1, row.o2)
    const next = explicitStep(2, 2, 0, 0, 1, 1, row.o1, row.o2)
    const Yrel = Math.min(counts.customer, counts.cash)
    assert(Math.min(next.cash, next.expo) === Yrel, 'split reduction')
    const k2 = updateK(updateK(0, true, row.o1), false, row.o2)
    const r2 = Math.min(next.cash, next.expo)
    const full = r2 === 0 || r2 === 2
    if (Math.abs(k2) === 0 && full) full0 = add(full0, row.w)
    else if (Math.abs(k2) === 0 && r2 === 1) one0 = add(one0, row.w)
    else if (Math.abs(k2) === 2 && full) full2 = add(full2, row.w)
    else if (Math.abs(k2) === 2 && r2 === 1) one2 = add(one2, row.w)
    else throw new Error(`unexpected split successor ${k2} ${r2}`)
  }
  return { full0, one0, full2, one2, bothConc, bothEarly, predictiveConc, predictiveEarly }
}

function leaderCoefficients(k: number, units: 1 | 2) {
  const z = rat(1 + 4 ** k)
  let stage = stageCost(units, units, 0, k)
  const buckets = new Map<string, Rat>()
  for (const row of joint(units, 0, k)) {
    const counts = earlyCounts(units, 0, row.o1, row.o2)
    const Yrel = Math.min(counts.customer, counts.cash)
    const k2 = row.o1 ? updateK(k, true, row.o1) : k
    const r2 = 2 - units + Yrel
    const key = `${Math.abs(k2)}|${r2 === 1 ? 1 : 2}`
    buckets.set(key, add(buckets.get(key) ?? ZERO, row.w))
  }
  const scaled = (absK: number, r: number) => {
    const p = buckets.get(`${absK}|${r}`) ?? ZERO
    return mul(z, div(p, rat(1 + 4 ** absK)))
  }
  return {
    stage: mul(z, stage),
    upFull: scaled(k + 1, 2),
    upOne: scaled(k + 1, 1),
    downFull: scaled(k - 1, 2),
    downOne: scaled(k - 1, 1),
  }
}

export function checkAlgebra(): void {
  assert(scmp(X, surd(rat(95, 100))) > 0 && scmp(X, surd(rat(97, 100))) < 0, 'x bounds')
  assert(scmp(Y, surd(rat(-19, 1000))) > 0 && scmp(Y, surd(rat(-18, 1000))) < 0, 'y bounds')
  assert(seq(ssub(smul(RHO, RHO), sadd(smul(surd(10), RHO), surd(-8))), surd(0)), 'rho^2 - 10 rho + 8')
  assert(seq(X, surd(rat(651, 127), rat(-385, 381))), 'x rewritten')
  for (let k = 1; k <= 12; k++) {
    const f = leaderCoefficients(k, 2)
    const g = leaderCoefficients(k, 1)
    assert(eq(f.stage, rat(3, 5)) && eq(f.upFull, rat(1, 5)) && eq(f.downFull, rat(4, 5)) && eq(f.upOne, ZERO) && eq(f.downOne, ZERO), `F coefficients ${k}`)
    assert(eq(g.stage, rat(3, 10)) && eq(g.upFull, rat(1, 10)) && eq(g.upOne, rat(1, 10)) && eq(g.downOne, rat(4, 5)) && eq(g.downFull, ZERO), `G coefficients ${k}`)
    assert(seq(Fk(k), sadd(sadd(surd(rat(3, 5)), sscale(Fk(k + 1), rat(1, 5))), sscale(Fk(k - 1), rat(4, 5)))), `F recurrence ${k}`)
    assert(seq(Gk(k), sadd(sadd(sadd(surd(rat(3, 10)), sscale(Fk(k + 1), rat(1, 10))), sscale(Gk(k + 1), rat(1, 10))), sscale(Gk(k - 1), rat(4, 5)))), `G recurrence ${k}`)
    assert(seq(Dk(k), sadd(sadd(surd(rat(3, 10)), sscale(Dk(k + 1), rat(1, 10))), sscale(Dk(k - 1), rat(4, 5)))), `D recurrence ${k}`)
    assert(scmp(Dk(k), surd(0)) > 0, `D positive ${k}`)
  }
  assert(seq(sscale(Gk(0), rat(10)), sadd(sadd(surd(3), Fk(1)), sscale(Gk(1), rat(3)))), 'G boundary')
  assert(seq(sscale(Fk(0), rat(25)), sadd(sadd(sadd(surd(11), Fk(2)), Gk(2)), sscale(sadd(Fk(0), Gk(0)), rat(4)))), 'F boundary')
  const limit = sscale(X, rat(5, 32))
  assert(seq(limit, LIMIT), 'limit identity')
  assert(scmp(limit, surd(rat(149936158926n, 10n ** 12n))) > 0, 'interval low')
  assert(scmp(limit, surd(rat(149936182311n, 10n ** 12n))) < 0, 'interval high')
  assert(scmp(ssub(X, Y), surd(1)) < 0, 'x-y < 1')
  assert(scmp(X, surd(1)) < 0, 'x < 1')
  assert(scmp(Gk(0), surd(0)) > 0 && scmp(J(1, 0), surd(1)) < 0 && scmp(J(2, 0), surd(1)) < 0, 'origin values')
  for (let k = 0; k <= 8; k++) {
    assert(scmp(ssub(Dk(k + 1), Dk(k)), surd(0)) > 0, `D increases ${k}`)
    const growth = ssub(Gk(k + 1), Gk(k))
    assert(scmp(growth, surd(0)) > 0, `G increases ${k}`)
  }
  const dStepBound = smul(ssub(surd(3), Y), surd(rat(-4), rat(1)))
  assert(scmp(dStepBound, surd(rat(38, 100))) < 0, 'D step bound')
  for (let k = 0; k <= 20; k++) {
    for (const r of [0, 1, 2]) {
      const value = J(r, k)
      assert(scmp(value, surd(0)) > 0 && scmp(value, surd(1)) < 0, `J range ${r} ${k}`)
    }
    assert(eq(expectedY(1, 1, k), rat(29, 50)) && eq(expectedY(1, 1, -k), rat(29, 50)), `split EY ${k}`)
    assert(eq(stageCost(2, 1, 1, k), rat(11, 50)), `split stage ${k}`)
    const leader = rat(4 ** k, 1 + 4 ** k)
    if (k > 0) {
      assert(eq(stageCost(1, 0, 1, k), mul(rat(3, 10), leader)), `trailer one ${k}`)
      assert(eq(stageCost(2, 0, 2, k), mul(rat(6, 10), leader)), `trailer two ${k}`)
    }
  }
  for (let k = 2; k <= 24; k++) {
    const bound = surd(rat(k + 1, 1 + 4 ** k))
    assert(scmp(J(2, k), bound) < 0 && scmp(J(1, k), bound) < 0, `tail value ${k}`)
    assert(cmp(rat(k + 1, 1 + 4 ** k), rat(3, 17)) <= 0, `tail bound ${k}`)
    assert(cmp(rat(k + 2, 1 + 4 ** (k + 1)), rat(k + 1, 1 + 4 ** k)) < 0, `tail decreasing ${k}`)
    assert(scmp(surd(rat(11, 50)), J(2, k)) > 0, `split beats tail ${k}`)
    assert(scmp(surd(rat(24, 85)), J(1, k)) > 0 && scmp(surd(rat(24, 85)), J(2, k)) > 0, `trailer beats tail ${k}`)
  }
}

export function checkBoundariesAndMargins() {
  const boundary = boundaryProbabilities()
  assert(eq(boundary.full0, rat(4, 25)) && eq(boundary.one0, rat(4, 25)), 'tie full/one')
  assert(eq(boundary.full2, rat(17, 50)) && eq(boundary.one2, rat(17, 50)), 'moved full/one')
  assert(eq(boundary.bothConc, rat(4, 25)), 'both concordant')
  assert(eq(boundary.bothEarly, rat(1, 25)), 'both early')
  assert(eq(boundary.predictiveConc, rat(1, 4)), 'product concordance')
  assert(eq(boundary.predictiveEarly, rat(1, 16)), 'product both early')
  const named = [
    { k: 0, r: 2, action: [2, 0] as [number, number], excess: surd(rat(-659, 635), rat(77, 254)) },
    { k: 1, r: 1, action: [0, 1] as [number, number], excess: surd(rat(4853, 3175), rat(-42, 127)) },
    { k: 1, r: 2, action: [0, 2] as [number, number], excess: surd(rat(9, 25)) },
    { k: 1, r: 2, action: [1, 1] as [number, number], excess: surd(rat(292, 125), rat(-14, 25)) },
  ]
  for (const row of named) {
    const got = ssub(actionValue(row.r, row.r, row.k, row.action[0], row.action[1]), J(row.r, row.k))
    assert(seq(got, row.excess), `margin ${row.k} ${row.r}`)
    assert(scmp(got, surd(0)) > 0, `margin positive ${row.k}`)
  }
  return { boundary, named: named.map((row) => ({ ...row, excess: sshow(row.excess), approx: snum(row.excess) })) }
}

export function checkExplicitActions(kMax: number) {
  let checked = 0
  for (let k = -kMax; k <= kMax; k++) {
    for (let cash = 0; cash <= 2; cash++) {
      for (let expo = 0; expo <= 2; expo++) {
        const r = Math.min(cash, expo)
        const winners: Array<[number, number]> = []
        let best: Surd | null = null
        const values: Array<{ action: [number, number]; value: Surd }> = []
        for (let x = 0; x <= cash; x++) {
          for (let y = 0; y <= expo; y++) {
            if (x + y > r) continue
            const value = actionValue(cash, expo, k, x, y)
            values.push({ action: [x, y], value })
            checked += 1
            if (!best || scmp(value, best) < 0) {
              best = value
              winners.length = 0
              winners.push([x, y])
            } else if (best && seq(value, best)) winners.push([x, y])
          }
        }
        const target = J(r, k)
        assert(best !== null && seq(best, target), `Bellman value ${k} ${cash} ${expo}`)
        assert(sameActions(winners, prescribed(r, k)), `winners ${k} ${cash} ${expo} ${JSON.stringify(winners)}`)
        for (const row of values) assert(scmp(row.value, target) >= 0, `action below J ${k}`)
      }
    }
  }
  return checked
}

export function checkReduction(windows: number) {
  type State = { cash: number; expo: number; arrCash: number; arrExpo: number; k: number }
  const start: State = { cash: 2, expo: 2, arrCash: 0, arrExpo: 0, k: 0 }
  const seen = new Set<string>([JSON.stringify(start)])
  let frontier = [start]
  let mismatches = 0
  let unequal = 0
  for (let step = 0; step < windows; step++) {
    const next: State[] = []
    for (const state of frontier) {
      assert(state.cash + state.arrCash === 2 && state.expo + state.arrExpo === 2, 'lag invariant')
      if (state.cash !== state.expo) unequal += 1
      const r = Math.min(state.cash, state.expo)
      for (let x = 0; x <= r; x++) {
        for (let y = 0; y <= r - x; y++) {
          for (const row of joint(x, y, state.k)) {
            const counts = earlyCounts(x, y, row.o1, row.o2)
            const moved = explicitStep(state.cash, state.expo, state.arrCash, state.arrExpo, x, y, row.o1, row.o2)
            const Yrel = Math.min(counts.customer, counts.cash)
            if (Math.min(moved.cash, moved.expo) !== 2 - (x + y) + Yrel) mismatches += 1
            let k2 = state.k
            if (x > 0 && row.o1) k2 = updateK(k2, true, row.o1)
            if (y > 0 && row.o2) k2 = updateK(k2, false, row.o2)
            const child = { cash: moved.cash, expo: moved.expo, arrCash: moved.arrCash, arrExpo: moved.arrExpo, k: k2 }
            const key = JSON.stringify(child)
            if (!seen.has(key)) {
              seen.add(key)
              next.push(child)
            }
          }
        }
      }
    }
    frontier = next
  }
  assert(mismatches === 0, 'reduction mismatch')
  return { states: seen.size, mismatches, unequal }
}

function slopes(T: number): Rat[] {
  const seq = [ONE]
  for (let i = 1; i < T; i++) seq.push(sub(ONE, mul(rat(3, 5), seq[i - 1])))
  return seq
}

export function finiteOptimum(T: number, weighted: boolean) {
  const seq = weighted ? slopes(T) : null
  const memo = new Map<string, Rat>()
  const deviations: string[] = []
  function value(h: number, r: number, k: number): Rat {
    if (h === 0) return ZERO
    if (r === 0) return value(h - 1, 2, k)
    const key = `${h}|${r}|${k}`
    const hit = memo.get(key)
    if (hit) return hit
    let best: Rat | null = null
    let winners: Array<[number, number]> = []
    for (let x = 0; x <= r; x++) {
      for (let y = 0; y <= r - x; y++) {
        const m = x + y
        let total = weighted && seq
          ? add(mul(seq[h - 1], rat(r - m)), mul(h === 1 ? ZERO : seq[h - 2], sub(mul(A, rat(m)), expectedY(x, y, k))))
          : stageCost(r, x, y, k)
        if (h > 1) {
          for (const row of joint(x, y, k)) {
            const counts = earlyCounts(x, y, row.o1, row.o2)
            const Yrel = Math.min(counts.customer, counts.cash)
            let k2 = k
            if (x > 0 && row.o1) k2 = updateK(k2, true, row.o1)
            if (y > 0 && row.o2) k2 = updateK(k2, false, row.o2)
            total = add(total, mul(row.w, value(h - 1, 2 - m + Yrel, k2)))
          }
        }
        if (!best || cmp(total, best) < 0) {
          best = total
          winners = [[x, y]]
        } else if (best && eq(total, best)) winners.push([x, y])
      }
    }
    if (!best) throw new Error('no action')
    const want = prescribed(r, k)
    if (weighted && h === 1) {
      const full = winners.every((action) => action[0] + action[1] === r)
      const covers = want.every((action) => winners.some((got) => got[0] === action[0] && got[1] === action[1]))
      if (!full || !covers) deviations.push(`${h}|${r}|${k}`)
    } else if (!sameActions(winners, want)) deviations.push(`${h}|${r}|${k}`)
    memo.set(key, best)
    return best
  }
  const cost = value(T, 2, 0)
  return { cost, deviations, states: memo.size }
}

export function informedDeployments(T: number): Rat {
  return mul(rat(2), slopes(T).reduce((sum, slope) => add(sum, slope), ZERO))
}

export function finiteDeploymentRegret(T: number): Rat {
  const memo = new Map<string, Rat>()
  function value(h: number, r: number, k: number): Rat {
    if (h === 0) return ZERO
    if (r === 0) return value(h - 1, 2, k)
    const key = `${h}|${r}|${k}`
    const hit = memo.get(key)
    if (hit) return hit
    let best = ZERO
    for (let x = 0; x <= r; x++) {
      for (let y = 0; y <= r - x; y++) {
        let total = rat(x + y)
        if (h > 1) {
          for (const row of joint(x, y, k)) {
            const counts = earlyCounts(x, y, row.o1, row.o2)
            const Yrel = Math.min(counts.customer, counts.cash)
            let k2 = k
            if (x > 0 && row.o1) k2 = updateK(k2, true, row.o1)
            if (y > 0 && row.o2) k2 = updateK(k2, false, row.o2)
            total = add(total, mul(row.w, value(h - 1, 2 - (x + y) + Yrel, k2)))
          }
        }
        if (cmp(total, best) > 0) best = total
      }
    }
    memo.set(key, best)
    return best
  }
  return div(sub(informedDeployments(T), value(T, 2, 0)), rat(2))
}

export function buildReport(smokeMode: boolean) {
  checkAlgebra()
  const margins = checkBoundariesAndMargins()
  const explicit = checkExplicitActions(smokeMode ? 4 : 8)
  const reduction = checkReduction(smokeMode ? 4 : 6)
  const unweightedT = smokeMode ? 6 : 12
  const weightedT = smokeMode ? 6 : 12
  const unweighted = finiteOptimum(unweightedT, false)
  const weighted = finiteOptimum(weightedT, true)
  const weightedRegret = finiteDeploymentRegret(weightedT)
  assert(unweighted.deviations.length === 0, 'unweighted scan')
  assert(weighted.deviations.length === 0, 'weighted scan')
  const limit = LIMIT
  return {
    baseline: {
      manuscript: 'Two Clocks, One Float, Version 5.5',
      researchBranch: 'research/two-clock-learning-limit',
      parentCheckpoint: 'research/report/two-clock-learning-limit.md',
    },
    proved: {
      infinitePolicy: 'For the infinite unweighted problem at n=2 and 40/10, deploy every free unit, split on a two-unit tie, and otherwise concentrate on the posterior leader.',
      infiniteCost: 'J(2,0) = x/2, with x = (1953 - 385*sqrt(17))/381.',
      limitingRegretPerUnit: '(9765 - 1925*sqrt(17))/12192',
      splitStageCost: '11/50 for every posterior',
      bothConcordantAtPrior: '4/25',
      bothEarlyAtPrior: '1/25',
      finiteHorizonOptimality: 'Not claimed. The stationary rule is the infinite unweighted optimum.',
    },
    values: {
      x: sshow(X),
      y: sshow(Y),
      infiniteCost: sshow(sscale(X, HALF)),
      infiniteCostPerUnit: sshow(sscale(X, rat(1, 4))),
      limitingRegretPerUnit: sshow(limit),
      limitingRegretDecimal: snum(limit),
      concentratingLimit: '25/96',
      relativeReductionApprox: 1 - snum(limit) / (25 / 96),
    },
    boundaries: {
      fullOrZeroAtTie: show(margins.boundary.full0),
      oneAtTie: show(margins.boundary.one0),
      fullOrZeroAtTwo: show(margins.boundary.full2),
      oneAtTwo: show(margins.boundary.one2),
      bothConcordant: show(margins.boundary.bothConc),
      bothEarly: show(margins.boundary.bothEarly),
      productOfPredictiveConcordance: show(margins.boundary.predictiveConc),
      productOfPredictiveBothEarly: show(margins.boundary.predictiveEarly),
    },
    margins: margins.named,
    checks: {
      explicitActions: explicit,
      reduction,
      unweightedHorizon: unweightedT,
      unweightedOptimalCost: show(unweighted.cost),
      unweightedOptimalCostPerUnit: num(unweighted.cost) / 2,
      unweightedRuleMatches: unweighted.deviations.length === 0,
      weightedHorizon: weightedT,
      weightedOptimalRegretPerUnit: show(weightedRegret),
      weightedOptimalRegretDecimal: num(weightedRegret),
      weightedRuleMatches: weighted.deviations.length === 0,
    },
    unresolved: [
      'Finite-horizon optimality of the stationary rule is not proved for every horizon.',
      'The closed form is not claimed for capacities other than two, asymmetric laws, other shock couplings, or delayed evidence.',
    ],
  }
}

function main() {
  const report = buildReport(smoke)
  mkdirSync(dirname(outPath), { recursive: true })
  const target = smoke ? outPath.replace('two-unit.json', 'two-unit-smoke.json') : outPath
  writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`)
  console.log(`limit ${report.values.limitingRegretDecimal}`)
  console.log(`both concordant ${report.boundaries.bothConcordant}; both early ${report.boundaries.bothEarly}`)
  console.log(`explicit actions ${report.checks.explicitActions}`)
  console.log(`unweighted T=${report.checks.unweightedHorizon} cost/unit ${report.checks.unweightedOptimalCostPerUnit}`)
  console.log(`weighted T=${report.checks.weightedHorizon} regret/unit ${report.checks.weightedOptimalRegretDecimal}`)
  console.log(`wrote ${target}`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
