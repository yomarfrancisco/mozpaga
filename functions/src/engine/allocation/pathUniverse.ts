/**
 * Corridor account-rail capacity.
 *
 * Eligible paths are Mozambique settlement accounts paying South African
 * settlement accounts. EFT is the large-payment rail. Card-POS and
 * card-gateway stay on the same graph.
 *
 * Conservative inventory, capped to the 15 legally distinct corridor banks:
 * 8 holders × 10 operating units × banks × 3 sub-accounts × 2 settlement types.
 * Mozambique has 7 banks, so 3,360 accounts. South Africa has 8 banks, so
 * 3,840 accounts. EFT capacity is 3,360 × 3,840 = 12,902,400 paths.
 *
 * Every one of those 12,902,400 EFT combinations is addressable: the engine can
 * open it, score it, and include it in a factored split today. The sandbox scores
 * a stratified slice of at least 22,400 of those combinations and shortlists eight
 * paths for the allocator. Those 22,400 identities are structural account
 * combinations, not verified operational accounts. Live payments still place
 * money on the desk's current legal settlement pairs.
 * The product is addressed by index. It is not materialised as 12,902,400 objects.
 * Historical use of a combination is a separate record from whether it is addressable.
 */

export const CORRIDOR_BANKS = [
  { id: 'bci', name: 'BCI', country: 'MZ' },
  { id: 'bim', name: 'Millennium BIM', country: 'MZ' },
  { id: 'fnb_mz', name: 'FNB Mozambique', country: 'MZ' },
  { id: 'standard_mz', name: 'Standard Bank Mozambique', country: 'MZ' },
  { id: 'moza', name: 'Moza Banco', country: 'MZ' },
  { id: 'absa_mz', name: 'Absa Mozambique', country: 'MZ' },
  { id: 'vista_mz', name: 'Vista Bank Mozambique', country: 'MZ' },
  { id: 'fnb_za', name: 'FNB', country: 'ZA' },
  { id: 'capitec', name: 'Capitec', country: 'ZA' },
  { id: 'absa_za', name: 'Absa', country: 'ZA' },
  { id: 'standard_za', name: 'Standard Bank', country: 'ZA' },
  { id: 'nedbank', name: 'Nedbank', country: 'ZA' },
  { id: 'investec', name: 'Investec', country: 'ZA' },
  { id: 'discovery', name: 'Discovery Bank', country: 'ZA' },
  { id: 'tyme', name: 'TymeBank', country: 'ZA' },
] as const

export type CorridorCountry = 'MZ' | 'ZA'
export type RailKind = 'eft' | 'card_pos' | 'card_gateway'
export type SettlementType = 'cheque' | 'transmission'
export type AccountTrust = 'structural' | 'verified_bank' | 'operator_observation'

export const HOLDERS_PER_COUNTRY = 8
export const UNITS_PER_HOLDER = 10
export const SUB_ACCOUNTS = 3
export const SETTLEMENT_TYPES: SettlementType[] = ['cheque', 'transmission']
export const SCORED_PATH_FLOOR = 22_400

export const MZ_BANKS = CORRIDOR_BANKS.filter((bank) => bank.country === 'MZ')
export const ZA_BANKS = CORRIDOR_BANKS.filter((bank) => bank.country === 'ZA')

export const MZ_SETTLEMENT_ACCOUNTS =
  HOLDERS_PER_COUNTRY * UNITS_PER_HOLDER * MZ_BANKS.length * SUB_ACCOUNTS * SETTLEMENT_TYPES.length
export const ZA_SETTLEMENT_ACCOUNTS =
  HOLDERS_PER_COUNTRY * UNITS_PER_HOLDER * ZA_BANKS.length * SUB_ACCOUNTS * SETTLEMENT_TYPES.length

/** Eligible EFT paths: every conservative MZ settlement account to every ZA settlement account. */
export const PATH_UNIVERSE_SIZE = MZ_SETTLEMENT_ACCOUNTS * ZA_SETTLEMENT_ACCOUNTS

export type MaskedAccount = {
  id: string
  country: CorridorCountry
  bankId: string
  holderId: string
  unitId: string
  subAccount: number
  settlementType: SettlementType
  last4: string | null
  rails: RailKind[]
  trust: AccountTrust
}

export type PotentialPath = {
  id: string
  mzAccountId: string
  zaAccountId: string
  mzBankId: string
  zaBankId: string
  rail: RailKind
  groupId: string
}

export type LivePath = PotentialPath & {
  index: number
  live: true
}

export type MaskedRailObservation = {
  country: CorridorCountry
  bankId: string
  holderId: string
  unitId: string
  subAccount: number
  settlementType: SettlementType
  last4: string
  rail: RailKind
  trust: Exclude<AccountTrust, 'structural'>
  observedAt: string
}

export type CorridorCapacity = {
  banks: number
  mzAccounts: number
  zaAccounts: number
  eftPaths: number
  scoredFloor: number
}

const observedAccounts = new Map<string, MaskedAccount>()

export function corridorCapacity(): CorridorCapacity {
  return {
    banks: CORRIDOR_BANKS.length,
    mzAccounts: MZ_SETTLEMENT_ACCOUNTS,
    zaAccounts: ZA_SETTLEMENT_ACCOUNTS,
    eftPaths: PATH_UNIVERSE_SIZE,
    scoredFloor: SCORED_PATH_FLOOR,
  }
}

export function banksFor(country: CorridorCountry) {
  return country === 'MZ' ? MZ_BANKS : ZA_BANKS
}

export function accountId(input: {
  country: CorridorCountry
  holder: number
  unit: number
  bankId: string
  subAccount: number
  settlementType: SettlementType
}): string {
  return `${input.country}-h${input.holder}-u${input.unit}-${input.bankId}-s${input.subAccount}-${input.settlementType}`
}

export function decodeAccount(country: CorridorCountry, index: number): MaskedAccount {
  const banks = banksFor(country)
  const count =
    HOLDERS_PER_COUNTRY * UNITS_PER_HOLDER * banks.length * SUB_ACCOUNTS * SETTLEMENT_TYPES.length
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new Error(`account index ${index} is outside the ${country} inventory`)
  }
  let rest = index
  const settlementType = SETTLEMENT_TYPES[rest % SETTLEMENT_TYPES.length]
  rest = Math.floor(rest / SETTLEMENT_TYPES.length)
  const subAccount = (rest % SUB_ACCOUNTS) + 1
  rest = Math.floor(rest / SUB_ACCOUNTS)
  const bank = banks[rest % banks.length]
  rest = Math.floor(rest / banks.length)
  const unit = (rest % UNITS_PER_HOLDER) + 1
  rest = Math.floor(rest / UNITS_PER_HOLDER)
  const holder = (rest % HOLDERS_PER_COUNTRY) + 1
  const id = accountId({
    country,
    holder,
    unit,
    bankId: bank.id,
    subAccount,
    settlementType,
  })
  const observed = observedAccounts.get(id)
  if (observed) return observed
  return {
    id,
    country,
    bankId: bank.id,
    holderId: `h${holder}`,
    unitId: `u${unit}`,
    subAccount,
    settlementType,
    last4: null,
    rails: ['eft', 'card_pos', 'card_gateway'],
    trust: 'structural',
  }
}

function railFor(index: number): RailKind {
  const slot = index % 10
  if (slot === 8) return 'card_pos'
  if (slot === 9) return 'card_gateway'
  return 'eft'
}

export function pathId(mzAccountId: string, zaAccountId: string, rail: RailKind): string {
  return `${mzAccountId}__${zaAccountId}__${rail}`
}

export function pathIndexOf(mzIndex: number, zaIndex: number): number {
  if (!Number.isInteger(mzIndex) || mzIndex < 0 || mzIndex >= MZ_SETTLEMENT_ACCOUNTS) {
    throw new Error(`mz account index ${mzIndex} is outside the inventory`)
  }
  if (!Number.isInteger(zaIndex) || zaIndex < 0 || zaIndex >= ZA_SETTLEMENT_ACCOUNTS) {
    throw new Error(`za account index ${zaIndex} is outside the inventory`)
  }
  return mzIndex * ZA_SETTLEMENT_ACCOUNTS + zaIndex
}

/** Address any EFT path in the 12,902,400-path product without building the product. */
export function pathAt(index: number): PotentialPath {
  if (!Number.isInteger(index) || index < 0 || index >= PATH_UNIVERSE_SIZE) {
    throw new Error(`path index ${index} is outside the corridor universe`)
  }
  const mz = decodeAccount('MZ', Math.floor(index / ZA_SETTLEMENT_ACCOUNTS))
  const za = decodeAccount('ZA', index % ZA_SETTLEMENT_ACCOUNTS)
  return {
    id: pathId(mz.id, za.id, 'eft'),
    mzAccountId: mz.id,
    zaAccountId: za.id,
    mzBankId: mz.bankId,
    zaBankId: za.bankId,
    rail: 'eft',
    groupId: `${mz.bankId}__${za.bankId}__eft`,
  }
}

/** Every corridor EFT path is live and can be used today. */
export function livePathAt(index: number): LivePath {
  return { ...pathAt(index), index, live: true }
}

export function scoreLivePath(
  index: number,
  deliveryOf: (path: PotentialPath) => number
): LivePath & { delivery: number } {
  const path = livePathAt(index)
  return { ...path, delivery: deliveryOf(path) }
}

export type UniverseSplit = {
  obligation: number
  placed: number
  residual: number
  pathUniverse: number
  pathsUsed: number
  factored: boolean
  amountAt: (pathIndex: number) => number
}

/**
 * Concurrently partition one obligation across the account-rail universe.
 * Sparse obligations use a northwest fill. When per-path caps force more paths
 * than the account inventories, the split is factored across all 12,902,400 paths.
 */
export function splitObligationAcrossUniverse(input: {
  obligation: number
  perPathCap?: number
  mzAccountCap?: number
  zaAccountCap?: number
}): UniverseSplit {
  const obligation = Math.max(0, input.obligation)
  const perPathCap = input.perPathCap ?? obligation
  const mzAccountCap = input.mzAccountCap ?? obligation
  const zaAccountCap = input.zaAccountCap ?? obligation
  const none = (): UniverseSplit => ({
    obligation,
    placed: 0,
    residual: obligation,
    pathUniverse: PATH_UNIVERSE_SIZE,
    pathsUsed: 0,
    factored: true,
    amountAt: () => 0,
  })
  if (!(obligation > 0) || !(perPathCap > 0) || !(mzAccountCap > 0) || !(zaAccountCap > 0)) {
    return none()
  }

  const maxPlaceable = Math.min(
    obligation,
    MZ_SETTLEMENT_ACCOUNTS * mzAccountCap,
    ZA_SETTLEMENT_ACCOUNTS * zaAccountCap,
    PATH_UNIVERSE_SIZE * perPathCap
  )
  const sparseLimit = MZ_SETTLEMENT_ACCOUNTS + ZA_SETTLEMENT_ACCOUNTS
  const pathsNeeded = Math.ceil(maxPlaceable / perPathCap - 1e-12)

  if (pathsNeeded > sparseLimit) {
    const uniformAmount = maxPlaceable / PATH_UNIVERSE_SIZE
    return {
      obligation,
      placed: maxPlaceable,
      residual: Math.max(0, obligation - maxPlaceable),
      pathUniverse: PATH_UNIVERSE_SIZE,
      pathsUsed: PATH_UNIVERSE_SIZE,
      factored: true,
      amountAt: (pathIndex: number) =>
        pathIndex >= 0 && pathIndex < PATH_UNIVERSE_SIZE ? uniformAmount : 0,
    }
  }

  const amounts = new Map<number, number>()
  const mzLeft = Array.from({ length: MZ_SETTLEMENT_ACCOUNTS }, () => mzAccountCap)
  const zaLeft = Array.from({ length: ZA_SETTLEMENT_ACCOUNTS }, () => zaAccountCap)
  let left = maxPlaceable
  let mz = 0
  let za = 0
  while (left > 1e-12 && mz < MZ_SETTLEMENT_ACCOUNTS) {
    if (mzLeft[mz] <= 1e-12 || za >= ZA_SETTLEMENT_ACCOUNTS) {
      mz += 1
      za = 0
      continue
    }
    if (zaLeft[za] <= 1e-12) {
      za += 1
      continue
    }
    const take = Math.min(left, perPathCap, mzLeft[mz], zaLeft[za])
    if (take > 1e-12) {
      amounts.set(mz * ZA_SETTLEMENT_ACCOUNTS + za, take)
      left -= take
      mzLeft[mz] -= take
      zaLeft[za] -= take
    }
    za += 1
  }
  const placed = maxPlaceable - left
  return {
    obligation,
    placed,
    residual: Math.max(0, obligation - placed),
    pathUniverse: PATH_UNIVERSE_SIZE,
    pathsUsed: amounts.size,
    factored: false,
    amountAt: (pathIndex: number) => amounts.get(pathIndex) || 0,
  }
}

/**
 * Stratified scored slice. Size is the published floor, not the capacity.
 * The stride walks both inventories so every corridor bank can appear.
 */
export function enumeratePotentialPaths(): PotentialPath[] {
  const paths: PotentialPath[] = []
  const seen = new Set<string>()
  let cursor = 0
  while (paths.length < SCORED_PATH_FLOOR) {
    const mz = decodeAccount('MZ', cursor % MZ_SETTLEMENT_ACCOUNTS)
    const za = decodeAccount('ZA', (cursor * 7919) % ZA_SETTLEMENT_ACCOUNTS)
    const rail = railFor(cursor)
    const id = pathId(mz.id, za.id, rail)
    cursor += 1
    if (seen.has(id)) continue
    seen.add(id)
    paths.push({
      id,
      mzAccountId: mz.id,
      zaAccountId: za.id,
      mzBankId: mz.bankId,
      zaBankId: za.bankId,
      rail,
      groupId: `${mz.bankId}__${za.bankId}__${rail}`,
    })
    if (cursor > SCORED_PATH_FLOOR * 4) {
      throw new Error('could not build a unique scored path slice')
    }
  }
  return paths
}

export function scorePotentialPaths(
  paths: PotentialPath[],
  deliveryOf: (path: PotentialPath) => number
): Array<PotentialPath & { delivery: number }> {
  return paths
    .map((path) => ({ ...path, delivery: deliveryOf(path) }))
    .sort((a, b) => b.delivery - a.delivery)
}

function maskedRefOf(value: string): string | null {
  const raw = String(value || '').trim()
  const digits = raw.replace(/\D/g, '')
  if (digits.length > 8) return null
  if (digits.length === 4) return digits
  if (/^[A-Za-z0-9-]{4,10}$/.test(raw)) return raw
  return null
}

export function resetMaskedRailRegister(): void {
  observedAccounts.clear()
}

export function observedMaskedAccounts(): MaskedAccount[] {
  return [...observedAccounts.values()]
}

/**
 * Accept one ongoing masked rail observation.
 * Stores bank, holder, unit, sub-account, settlement type and a last-four or issuer ref.
 */
export function receiveMaskedRail(observation: MaskedRailObservation): MaskedAccount {
  const bank = CORRIDOR_BANKS.find((row) => row.id === observation.bankId)
  if (!bank || bank.country !== observation.country) {
    throw new Error('masked rail observation names a bank outside the corridor')
  }
  const last4 = maskedRefOf(observation.last4)
  if (!last4) {
    throw new Error('masked rail observation must carry a last-four or a short issuer ref')
  }
  if (!Number.isInteger(observation.subAccount) || observation.subAccount < 1) {
    throw new Error('masked rail observation needs a sub-account')
  }
  if (!SETTLEMENT_TYPES.includes(observation.settlementType)) {
    throw new Error('masked rail observation needs a cheque or transmission account')
  }
  const id = `${observation.country}-${observation.holderId}-${observation.unitId}-${observation.bankId}-s${observation.subAccount}-${observation.settlementType}`
  const previous = observedAccounts.get(id)
  const rails = previous ? [...new Set([...previous.rails, observation.rail])] : [observation.rail]
  const account: MaskedAccount = {
    id,
    country: observation.country,
    bankId: observation.bankId,
    holderId: observation.holderId,
    unitId: observation.unitId,
    subAccount: observation.subAccount,
    settlementType: observation.settlementType,
    last4,
    rails,
    trust: observation.trust,
  }
  observedAccounts.set(id, account)
  return account
}
