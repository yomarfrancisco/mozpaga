/**
 * Independent check of Proposition 2 and the capital-equivalent example.
 *
 *   pnpm exec tsx research/scripts/paper-theory.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const outDir = join(root, 'research', 'results', 'paper')
mkdirSync(outDir, { recursive: true })

function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0
  let value = 1
  for (let i = 1; i <= k; i++) value = (value * (n - k + i)) / i
  return value
}

function binomPmf(m: number, j: number, q: number): number {
  return comb(m, j) * q ** j * (1 - q) ** (m - j)
}

function restrictedValue(n: number, k: number, M: number, q: number, firstWindow: number): number {
  let total = 0
  for (let s = 0; s <= firstWindow; s++) {
    const second = Math.min(n, Math.max(0, M - firstWindow), Math.max(0, k - firstWindow + s))
    total += binomPmf(firstWindow, s, q) * (firstWindow + second)
  }
  return total
}

function formulaValue(n: number, k: number, M: number, q: number): number {
  const m = Math.min(n, k, M)
  let total = 0
  for (let s = 0; s <= m; s++) total += binomPmf(m, s, q) * Math.min(m + n, M, k + s)
  return total
}

function bestFirstWindow(n: number, k: number, M: number, q: number): { best: number; value: number; maximizers: number[] } {
  const cap = Math.min(n, k, M)
  let best = -1
  const maximizers: number[] = []
  for (let j = 0; j <= cap; j++) {
    const value = restrictedValue(n, k, M, q, j)
    if (value > best + 1e-12) {
      best = value
      maximizers.length = 0
      maximizers.push(j)
    } else if (Math.abs(value - best) <= 1e-12) {
      maximizers.push(j)
    }
  }
  return { best, value: best, maximizers }
}

const failures: string[] = []
let checks = 0
for (let n = 1; n <= 6; n++) {
  for (let M = 1; M <= 2 * n + 2; M++) {
    for (let k = 0; k <= 2 * n + 2; k++) {
      for (const q of [0, 1 / 3, 0.5, 0.75, 1]) {
        checks += 1
        const formula = formulaValue(n, k, M, q)
        const brute = bestFirstWindow(n, k, M, q)
        if (Math.abs(formula - brute.value) > 1e-9) {
          failures.push(`formula mismatch n=${n} k=${k} M=${M} q=${q}: ${formula} vs ${brute.value}`)
        }
        if (!brute.maximizers.includes(Math.min(n, k, M))) {
          failures.push(`max first-window is not min(n,k,M) for n=${n} k=${k} M=${M} q=${q}: ${brute.maximizers.join(',')}`)
        }
      }
    }
  }
}

const tableA = []
for (const M of [8, 6]) {
  for (let k = 0; k <= 8; k++) {
    const bank = formulaValue(4, k, M, 0.5)
    const signal = formulaValue(4, k, M, 1)
    let equivalent = 0
    while (equivalent <= 8 && formulaValue(4, equivalent, M, 0.5) + 1e-12 < signal) equivalent += 1
    tableA.push({ k, M, bank, signal, gain: signal - bank, equivalent })
  }
}

const binding = {
  n: 4,
  k: 4,
  M: 6,
  uninformed: formulaValue(4, 4, 6, 0.5),
  informed: formulaValue(4, 4, 6, 1),
  gain: formulaValue(4, 4, 6, 1) - formulaValue(4, 4, 6, 0.5),
  maximizersUninformed: bestFirstWindow(4, 4, 6, 0.5).maximizers,
  maximizersInformed: bestFirstWindow(4, 4, 6, 1).maximizers,
}

const saturated = {
  n: 4,
  k: 6,
  M: 6,
  uninformed: formulaValue(4, 6, 6, 0.5),
  informed: formulaValue(4, 6, 6, 1),
  gain: 0,
}

const sevenUnits = formulaValue(4, 7, 8, 0.5)

const report = {
  proposition2: {
    checks,
    failures,
    passed: failures.length === 0,
    statement:
      'On every enumerated instance with n<=6, accepting min(n,k,M) invoices in the first window maximises expected timely payments, including the binding cases M<2n.',
  },
  tableA,
  capitalEquivalentExample: {
    k: 4,
    M: 8,
    uninformed: formulaValue(4, 4, 8, 0.5),
    informed: formulaValue(4, 4, 8, 1),
    sevenUninformed: sevenUnits,
    matchingRequires: 8,
  },
  bindingSharedConstraint: {
    ...binding,
    note: 'When M<2n the same maximising rule remains optimal on the enumerated grid. Information can still have value if cash, not M, is the scarce second-window resource. If M<=k and the first window already fills M, later reuse cannot raise throughput.',
  },
  saturatedLimit: saturated,
  extension:
    'The exhaustive check supports the same first-window rule for M<2n on small instances. This is a numerical verification, not a new theorem. A proof for the binding case would need the same coupling argument with M replacing 2n in the feasible set.',
}

writeFileSync(join(outDir, 'theory.json'), JSON.stringify(report, null, 2))
if (failures.length) {
  console.error(failures.slice(0, 20).join('\n'))
  process.exit(1)
}
console.log(`Proposition 2 checks passed: ${checks}`)
console.log(`Table A k=4 M=8: ${formulaValue(4, 4, 8, 0.5)} / ${formulaValue(4, 4, 8, 1)}; seven uninformed units ${sevenUnits}`)
console.log(`Binding M=6 k=4 gain ${binding.gain}`)
