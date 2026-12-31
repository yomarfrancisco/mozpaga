/**
 * Within-bank path intelligence. Development seeds 1000-1039 only.
 *
 *   pnpm exec tsx scripts/research-within-bank-paths.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { policyC, policyOracle } from '../functions/src/engine/control/policies'
import { LIVE_SAC_WEIGHTS } from '../functions/src/engine/control/sacLiveWeights'
import { runValidatedEpisode } from '../functions/src/engine/simulator/validatedDemand'
import { dayPhysicalBoundForSeed, runWithinBankEpisode } from '../functions/src/engine/simulator/withinBankEpisode'
import { DEVELOPMENT_SEEDS, solveExactDay, type WithinBankCondition } from '../functions/src/engine/simulator/withinBankWorld'
import type { InfoMode } from '../functions/src/engine/simulator/withinBankLearn'
import { episodeFailureBound, formatInterval, mean, pairedInterval } from '../functions/src/engine/simulator/researchStats'

const SEEDS = DEVELOPMENT_SEEDS
const MODES: InfoMode[] = ['none', 'bank', 'path', 'hierarchical', 'hierarchical-shared', 'clairvoyant-current', 'offline-day']
const CONDITIONS: WithinBankCondition[] = [
  'homogeneous',
  'weak-heterogeneity',
  'strong-heterogeneity',
  'congestion-divergence',
  'bank-contraction',
  'favouritism-switch',
  'sparse-observations',
  'stochastic-clocks',
]

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function summarise(
  condition: WithinBankCondition,
  mode: InfoMode,
  extra?: { admission?: 'accept-all' | 'commitment-safe'; allocator?: 'customer-first' | 'recovery-aware'; recentLimit?: number; explore?: boolean }
) {
  const rows = SEEDS.map((seed) =>
    runWithinBankEpisode({
      seed,
      condition,
      mode,
      admission: extra?.admission ?? 'accept-all',
      allocator: extra?.allocator ?? 'customer-first',
      recentLimit: extra?.recentLimit,
      explore: extra?.explore,
    })
  )
  const failed = rows.filter((row) => row.amountReliability + 1e-9 < 1).length
  return {
    condition,
    mode,
    onTime: mean(rows.map((row) => row.onTime)),
    accepted: mean(rows.map((row) => row.accepted)),
    reliability: mean(rows.map((row) => row.amountReliability)),
    countReliability: mean(rows.map((row) => row.countReliability)),
    productivity: mean(rows.map((row) => row.capitalProductivity)),
    failedAttempts: mean(rows.map((row) => row.failedAttempts)),
    concentration: mean(rows.map((row) => row.concentrationPath)),
    learningMae: mean(rows.map((row) => row.learningMae)),
    learningEarly: mean(rows.map((row) => row.learningMaeEarly)),
    learningLate: mean(rows.map((row) => row.learningMaeLate)),
    outstanding: mean(rows.map((row) => row.meanOutstanding)),
    unfunded: mean(rows.map((row) => row.unfunded)),
    failedEpisodes: failed,
    failBound: episodeFailureBound(failed, rows.length),
    rows,
  }
}

write('Within-bank path experiment. Development seeds 1000-1039. Evaluation seeds closed.')
write('Primary isolation: accept-all, customer-first allocator, zar 30, hold 0, no replenishment.')
write('Customer clock is acceptance + 18h. Deadline does not reset on delay or reroute.')
write('')

write('Exact small case')
const reuse = solveExactDay({
  invoices: [
    { id: 'i1', amount: 6, arriveAt: 0, deadlineAt: 18 },
    { id: 'i2', amount: 6, arriveAt: 5, deadlineAt: 23 },
  ],
  paths: [
    { id: 'a1', bankId: 'bank-a', access: 8, customerHours: 6, recoveryHours: 4 },
    { id: 'a2', bankId: 'bank-a', access: 8, customerHours: 7, recoveryHours: 5 },
  ],
  bankPool: { 'bank-a': 12 },
  openingLiquid: 6,
})
const scarce = solveExactDay({
  invoices: [
    { id: 'i1', amount: 6, arriveAt: 0, deadlineAt: 18 },
    { id: 'i2', amount: 6, arriveAt: 5, deadlineAt: 23 },
  ],
  paths: [
    { id: 'a1', bankId: 'bank-a', access: 8, customerHours: 6, recoveryHours: 4 },
    { id: 'a2', bankId: 'bank-a', access: 8, customerHours: 7, recoveryHours: 5 },
  ],
  bankPool: { 'bank-a': 6 },
  openingLiquid: 12,
})
write(`reuse exact on-time ${reuse.onTime}; bank-pool-6 exact on-time ${scarce.onTime}`)
write('')

const table: ReturnType<typeof summarise>[] = []
for (const condition of CONDITIONS) {
  write(`condition ${condition}`)
  write('mode | accepted | on-time | amt rel | count rel | productivity | failed attempts | path HHI | learn MAE | early MAE | late MAE | outstanding | unfunded | fail eps')
  for (const mode of MODES) {
    const row = summarise(condition, mode)
    table.push(row)
    write(
      `${mode} | ${row.accepted.toFixed(2)} | ${row.onTime.toFixed(2)} | ${row.reliability.toFixed(3)} | ${row.countReliability.toFixed(3)} | ${row.productivity.toFixed(2)} | ${row.failedAttempts.toFixed(2)} | ${row.concentration.toFixed(3)} | ${row.learningMae.toFixed(2)} | ${row.learningEarly.toFixed(2)} | ${row.learningLate.toFixed(2)} | ${row.outstanding.toFixed(2)} | ${row.unfunded.toFixed(2)} | ${row.failedEpisodes}/40`
    )
  }
  const bank = table.find((row) => row.condition === condition && row.mode === 'bank')!
  const hier = table.find((row) => row.condition === condition && row.mode === 'hierarchical-shared')!
  const path = table.find((row) => row.condition === condition && row.mode === 'path')!
  const clair = table.find((row) => row.condition === condition && row.mode === 'clairvoyant-current')!
  const offline = table.find((row) => row.condition === condition && row.mode === 'offline-day')!
  write(`paired hierarchical-shared minus bank ${formatInterval(pairedInterval(hier.rows.map((row, index) => row.onTime - bank.rows[index]!.onTime)))}`)
  write(`paired path minus bank ${formatInterval(pairedInterval(path.rows.map((row, index) => row.onTime - bank.rows[index]!.onTime)))}`)
  write(`paired clairvoyant minus hierarchical-shared ${formatInterval(pairedInterval(clair.rows.map((row, index) => row.onTime - hier.rows[index]!.onTime)))}`)
  write(`paired offline minus clairvoyant ${formatInterval(pairedInterval(offline.rows.map((row, index) => row.onTime - clair.rows[index]!.onTime)))}`)
  write(`mean physical day-bound ${mean(SEEDS.map((seed) => dayPhysicalBoundForSeed(seed, condition))).toFixed(2)}`)
  write('')
}

write('Allocator isolation: recovery-aware ranking with cold-start exploration of unseen paths')
write('condition | none | bank | path | hierarchical-shared | clairvoyant | path-bank | hier-bank')
for (const condition of [...CONDITIONS, 'path-clone-3', 'path-diversity-3', 'bank-diversity-3'] as WithinBankCondition[]) {
  const none = summarise(condition, 'none', { allocator: 'recovery-aware' })
  const bank = summarise(condition, 'bank', { allocator: 'recovery-aware' })
  const path = summarise(condition, 'path', { allocator: 'recovery-aware' })
  const hier = summarise(condition, 'hierarchical-shared', { allocator: 'recovery-aware' })
  const clair = summarise(condition, 'clairvoyant-current', { allocator: 'recovery-aware' })
  write(
    `${condition} | ${none.onTime.toFixed(2)} | ${bank.onTime.toFixed(2)} | ${path.onTime.toFixed(2)} | ${hier.onTime.toFixed(2)} | ${clair.onTime.toFixed(2)} | ${formatInterval(pairedInterval(path.rows.map((row, index) => row.onTime - bank.rows[index]!.onTime)))} | ${formatInterval(pairedInterval(hier.rows.map((row, index) => row.onTime - bank.rows[index]!.onTime)))}`
  )
}
write('')

write('Commitment-safe overlay, same routing information')
for (const condition of ['homogeneous', 'weak-heterogeneity', 'strong-heterogeneity', 'congestion-divergence'] as WithinBankCondition[]) {
  const bank = summarise(condition, 'bank', { admission: 'commitment-safe' })
  const path = summarise(condition, 'path', { admission: 'commitment-safe' })
  write(
    `${condition} commitment-safe bank accepted ${bank.accepted.toFixed(2)} on-time ${bank.onTime.toFixed(2)} rel ${bank.reliability.toFixed(3)} | path accepted ${path.accepted.toFixed(2)} on-time ${path.onTime.toFixed(2)} rel ${path.reliability.toFixed(3)}`
  )
}
write('')

write('Favouritism switch with recent memory')
const stale = summarise('favouritism-switch', 'path')
const recent = summarise('favouritism-switch', 'path', { recentLimit: 12 })
write(`path all-history ${stale.onTime.toFixed(2)}; path last-12 ${recent.onTime.toFixed(2)}; paired ${formatInterval(pairedInterval(recent.rows.map((row, index) => row.onTime - stale.rows[index]!.onTime)))}`)
write('')

write('Path diversity, same bank pools; bank diversity adds a pool')
write('Customer-first path learning. path-clone-3 copies an existing fast-customer path. path-diversity-3 adds an economically distinct path. bank-diversity-3 adds a third bank pool.')
for (const condition of ['strong-heterogeneity', 'path-clone-3', 'path-diversity-3', 'bank-diversity-3'] as WithinBankCondition[]) {
  const none = summarise(condition, 'none')
  const bank = summarise(condition, 'bank')
  const path = summarise(condition, 'path')
  const hier = summarise(condition, 'hierarchical-shared')
  const clair = summarise(condition, 'clairvoyant-current')
  write(
    `${condition} | none ${none.onTime.toFixed(2)} | bank ${bank.onTime.toFixed(2)} | path ${path.onTime.toFixed(2)} | hierarchical-shared ${hier.onTime.toFixed(2)} | clairvoyant ${clair.onTime.toFixed(2)} | bound ${mean(SEEDS.map((seed) => dayPhysicalBoundForSeed(seed, condition))).toFixed(2)}`
  )
}

write('')
write('Clone and diversity controls, recovery-aware ranking')
write('world | explore | bank | path | path minus strong | path minus bank')
const diversityWorlds = ['strong-heterogeneity', 'path-clone-3', 'path-diversity-3', 'bank-diversity-3'] as WithinBankCondition[]
const diversityRecord: Record<string, unknown> = {}
for (const explore of [false, true]) {
  const pathRows: Record<string, ReturnType<typeof summarise>> = {}
  for (const condition of diversityWorlds) {
    const bank = summarise(condition, 'bank', { allocator: 'recovery-aware', explore })
    const path = summarise(condition, 'path', { allocator: 'recovery-aware', explore })
    pathRows[condition] = path
    diversityRecord[`${condition}|${explore ? 'explore' : 'noexplore'}`] = {
      bank: bank.onTime,
      path: path.onTime,
      pathMinusBank: pairedInterval(path.rows.map((row, index) => row.onTime - bank.rows[index]!.onTime)),
    }
  }
  const strong = pathRows['strong-heterogeneity']!
  for (const condition of diversityWorlds) {
    const path = pathRows[condition]!
    const bank = summarise(condition, 'bank', { allocator: 'recovery-aware', explore })
    write(
      `${condition} | ${explore ? 'on' : 'off'} | ${bank.onTime.toFixed(3)} | ${path.onTime.toFixed(3)} | ${formatInterval(pairedInterval(path.rows.map((row, index) => row.onTime - strong.rows[index]!.onTime)))} | ${formatInterval(pairedInterval(path.rows.map((row, index) => row.onTime - bank.rows[index]!.onTime)))}`
    )
  }
}

write('')
write('Information x allocation interaction. Exploration is reported separately from recovery-aware ranking.')
write('condition | bank CF | path CF | bank RA noexplore | path RA noexplore | bank RA explore | path RA explore | DiD RA noexplore | DiD RA explore')
const interactionConditions = ['homogeneous', 'strong-heterogeneity', 'favouritism-switch'] as WithinBankCondition[]
const interactionRecord: Record<string, unknown> = {}
for (const condition of interactionConditions) {
  const bankCf = summarise(condition, 'bank', { allocator: 'customer-first', explore: false })
  const pathCf = summarise(condition, 'path', { allocator: 'customer-first', explore: false })
  const bankRa = summarise(condition, 'bank', { allocator: 'recovery-aware', explore: false })
  const pathRa = summarise(condition, 'path', { allocator: 'recovery-aware', explore: false })
  const bankRaEx = summarise(condition, 'bank', { allocator: 'recovery-aware', explore: true })
  const pathRaEx = summarise(condition, 'path', { allocator: 'recovery-aware', explore: true })
  const did = (pathRecovery: typeof pathRa, bankRecovery: typeof bankRa) =>
    pairedInterval(
      pathRecovery.rows.map(
        (row, index) => row.onTime - bankRecovery.rows[index]!.onTime - (pathCf.rows[index]!.onTime - bankCf.rows[index]!.onTime)
      )
    )
  const didNo = did(pathRa, bankRa)
  const didEx = did(pathRaEx, bankRaEx)
  interactionRecord[condition] = {
    bankCustomerFirst: bankCf.onTime,
    pathCustomerFirst: pathCf.onTime,
    bankRecoveryNoExplore: bankRa.onTime,
    pathRecoveryNoExplore: pathRa.onTime,
    bankRecoveryExplore: bankRaEx.onTime,
    pathRecoveryExplore: pathRaEx.onTime,
    pathMinusBankCustomerFirst: pairedInterval(pathCf.rows.map((row, index) => row.onTime - bankCf.rows[index]!.onTime)),
    pathMinusBankRecoveryNoExplore: pairedInterval(pathRa.rows.map((row, index) => row.onTime - bankRa.rows[index]!.onTime)),
    pathMinusBankRecoveryExplore: pairedInterval(pathRaEx.rows.map((row, index) => row.onTime - bankRaEx.rows[index]!.onTime)),
    differenceInDifferencesNoExplore: didNo,
    differenceInDifferencesExplore: didEx,
  }
  write(
    `${condition} | ${bankCf.onTime.toFixed(3)} | ${pathCf.onTime.toFixed(3)} | ${bankRa.onTime.toFixed(3)} | ${pathRa.onTime.toFixed(3)} | ${bankRaEx.onTime.toFixed(3)} | ${pathRaEx.onTime.toFixed(3)} | ${formatInterval(didNo)} | ${formatInterval(didEx)}`
  )
}

write('')
write('Fragmented-liquidity revisit on the old three-path world')
const sac = policyC(LIVE_SAC_WEIGHTS, () => 0.3)
const fragmentedSac = SEEDS.map((seed) =>
  runValidatedEpisode({
    seed,
    mode: 'arriving',
    condition: 'fragmented-liquidity',
    admission: 'commitment-safe',
    choose: sac,
    deadlineMode: 'rolling-18-accept',
    openingZar: 30,
    openingHold: 0,
  })
)
const fragmentedAccept = SEEDS.map((seed) =>
  runValidatedEpisode({
    seed,
    mode: 'arriving',
    condition: 'fragmented-liquidity',
    admission: 'accept-all',
    choose: sac,
    deadlineMode: 'rolling-18-accept',
    openingZar: 30,
    openingHold: 0,
  })
)
const fragmentedOracleAccept = SEEDS.map((seed) =>
  runValidatedEpisode({
    seed,
    mode: 'arriving',
    condition: 'fragmented-liquidity',
    admission: 'accept-all',
    choose: policyOracle,
    deadlineMode: 'rolling-18-accept',
    openingZar: 30,
    openingHold: 0,
  })
)
write(
  `fragmented SAC commitment-safe on-time ${mean(fragmentedSac.map((row) => row.commercialOnTime ?? row.onTimeAccepted)).toFixed(2)} reliability ${mean(fragmentedSac.map((row) => row.commercialAmountReliability ?? row.amountReliability)).toFixed(3)} unfunded ${mean(fragmentedSac.map((row) => row.commercialUnfunded ?? row.unfunded)).toFixed(2)} accepted ${mean(fragmentedSac.map((row) => row.accepted)).toFixed(2)}`
)
write(
  `fragmented SAC accept-all on-time ${mean(fragmentedAccept.map((row) => row.commercialOnTime ?? row.onTimeAccepted)).toFixed(2)} reliability ${mean(fragmentedAccept.map((row) => row.commercialAmountReliability ?? row.amountReliability)).toFixed(3)} unfunded ${mean(fragmentedAccept.map((row) => row.commercialUnfunded ?? row.unfunded)).toFixed(2)} accepted ${mean(fragmentedAccept.map((row) => row.accepted)).toFixed(2)}`
)
write(
  `fragmented oracle-fallback accept-all on-time ${mean(fragmentedOracleAccept.map((row) => row.commercialOnTime ?? row.onTimeAccepted)).toFixed(2)} reliability ${mean(fragmentedOracleAccept.map((row) => row.commercialAmountReliability ?? row.amountReliability)).toFixed(3)} accepted ${mean(fragmentedOracleAccept.map((row) => row.accepted)).toFixed(2)}`
)
write('validatedDemand does not pass hidden remaining into choose(); policyOracle therefore falls back to speed-aware adaptive.')
write('fragmented daily typical capacities are about 28 + 24 + 18. Opening capital is 30. This world isolates each path; it is not within-bank fragmentation.')

const resultsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'research', 'results')
mkdirSync(resultsDir, { recursive: true })
writeFileSync(
  join(resultsDir, 'within-bank.json'),
  JSON.stringify(
    {
      seeds: '1000-1039',
      evaluationSeedsClosed: true,
      customerFirst: Object.fromEntries(
        CONDITIONS.map((condition) => [
          condition,
          {
            bank: table.find((row) => row.condition === condition && row.mode === 'bank')!.onTime,
            path: table.find((row) => row.condition === condition && row.mode === 'path')!.onTime,
          },
        ])
      ),
      diversity: diversityRecord,
      interaction: interactionRecord,
    },
    null,
    2
  )
)
