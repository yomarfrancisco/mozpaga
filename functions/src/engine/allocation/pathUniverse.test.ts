import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import {
  CORRIDOR_BANKS,
  MZ_SETTLEMENT_ACCOUNTS,
  PATH_UNIVERSE_SIZE,
  SCORED_PATH_FLOOR,
  ZA_SETTLEMENT_ACCOUNTS,
  corridorCapacity,
  enumeratePotentialPaths,
  livePathAt,
  observedMaskedAccounts,
  pathAt,
  pathIndexOf,
  scoreLivePath,
  receiveMaskedRail,
  resetMaskedRailRegister,
  scorePotentialPaths,
  splitObligationAcrossUniverse,
} from './pathUniverse'

describe('path universe', () => {
  beforeEach(() => {
    resetMaskedRailRegister()
  })

  it('counts the conservative account-rail capacity across 15 banks', () => {
    const capacity = corridorCapacity()
    assert.equal(CORRIDOR_BANKS.length, 15)
    assert.equal(CORRIDOR_BANKS.filter((bank) => bank.country === 'MZ').length, 7)
    assert.equal(CORRIDOR_BANKS.filter((bank) => bank.country === 'ZA').length, 8)
    assert.equal(MZ_SETTLEMENT_ACCOUNTS, 3_360)
    assert.equal(ZA_SETTLEMENT_ACCOUNTS, 3_840)
    assert.equal(PATH_UNIVERSE_SIZE, 12_902_400)
    assert.equal(capacity.eftPaths, 12_902_400)
    assert.ok(capacity.eftPaths >= SCORED_PATH_FLOOR)
  })

  it('scores at least 22,400 account-rail paths, mostly EFT', () => {
    const paths = enumeratePotentialPaths()
    assert.ok(paths.length >= SCORED_PATH_FLOOR)
    assert.equal(new Set(paths.map((path) => path.id)).size, paths.length)
    assert.ok(paths.every((path) => path.id.includes('__') && !path.id.startsWith('c')))
    assert.ok(paths.filter((path) => path.rail === 'eft').length > paths.length / 2)
    assert.ok(paths.some((path) => path.rail === 'card_pos'))
    assert.ok(paths.some((path) => path.rail === 'card_gateway'))
    const banks = new Set(paths.flatMap((path) => [path.mzBankId, path.zaBankId]))
    for (const bank of CORRIDOR_BANKS) assert.ok(banks.has(bank.id), bank.id)
  })

  it('scores every path in the scored slice', () => {
    const scored = scorePotentialPaths(enumeratePotentialPaths(), (path) =>
      path.rail === 'eft' ? 2 : 1
    )
    assert.ok(scored.length >= SCORED_PATH_FLOOR)
    assert.ok(scored[0].delivery >= scored[scored.length - 1].delivery)
  })

  it('keeps every corridor path live, scoreable, and allocatable today', () => {
    const scoredIds = new Set(enumeratePotentialPaths().map((path) => path.id))
    const samples = [
      0,
      1,
      22_400,
      pathIndexOf(17, 23),
      Math.floor(PATH_UNIVERSE_SIZE / 2),
      PATH_UNIVERSE_SIZE - 1,
    ]
    const split = splitObligationAcrossUniverse({
      obligation: PATH_UNIVERSE_SIZE,
      perPathCap: 1,
      mzAccountCap: ZA_SETTLEMENT_ACCOUNTS,
      zaAccountCap: MZ_SETTLEMENT_ACCOUNTS,
    })
    for (const index of samples) {
      const path = livePathAt(index)
      assert.equal(path.live, true)
      assert.equal(path.index, index)
      assert.equal(path.id, pathAt(index).id)
      const scored = scoreLivePath(index, () => 1)
      assert.equal(scored.delivery, 1)
      assert.equal(split.amountAt(index), 1)
    }
    assert.ok(scoredIds.size >= SCORED_PATH_FLOOR)
    assert.ok(scoredIds.size < PATH_UNIVERSE_SIZE)
    assert.equal(livePathAt(PATH_UNIVERSE_SIZE - 1).live, true)
    assert.throws(() => livePathAt(PATH_UNIVERSE_SIZE))
  })

  it('addresses every path in the 12,902,400-path product by index', () => {
    const first = pathAt(0)
    const last = pathAt(PATH_UNIVERSE_SIZE - 1)
    const middle = pathAt(pathIndexOf(17, 23))
    assert.equal(first.rail, 'eft')
    assert.equal(last.rail, 'eft')
    assert.notEqual(first.id, last.id)
    assert.equal(middle.id, pathAt(17 * ZA_SETTLEMENT_ACCOUNTS + 23).id)
    assert.throws(() => pathAt(PATH_UNIVERSE_SIZE))
  })

  it('can concurrently split one obligation across the full path universe', () => {
    const split = splitObligationAcrossUniverse({
      obligation: PATH_UNIVERSE_SIZE,
      perPathCap: 1,
      mzAccountCap: ZA_SETTLEMENT_ACCOUNTS,
      zaAccountCap: MZ_SETTLEMENT_ACCOUNTS,
    })
    assert.equal(split.pathUniverse, 12_902_400)
    assert.equal(split.placed, PATH_UNIVERSE_SIZE)
    assert.equal(split.residual, 0)
    assert.equal(split.pathsUsed, PATH_UNIVERSE_SIZE)
    assert.equal(split.factored, true)
    assert.equal(split.amountAt(0), 1)
    assert.equal(split.amountAt(PATH_UNIVERSE_SIZE - 1), 1)
    let mzOut = 0
    for (let za = 0; za < ZA_SETTLEMENT_ACCOUNTS; za++) mzOut += split.amountAt(za)
    assert.equal(mzOut, ZA_SETTLEMENT_ACCOUNTS)
    let zaIn = 0
    for (let mz = 0; mz < MZ_SETTLEMENT_ACCOUNTS; mz++) {
      zaIn += split.amountAt(mz * ZA_SETTLEMENT_ACCOUNTS)
    }
    assert.equal(zaIn, MZ_SETTLEMENT_ACCOUNTS)
  })

  it('keeps a sparse concurrent split inside shared account caps', () => {
    const split = splitObligationAcrossUniverse({
      obligation: 100,
      perPathCap: 100,
      mzAccountCap: 10,
      zaAccountCap: 10,
    })
    assert.equal(split.placed, 100)
    assert.equal(split.factored, false)
    assert.ok(split.pathsUsed >= 10)
    assert.ok(split.pathsUsed <= MZ_SETTLEMENT_ACCOUNTS + ZA_SETTLEMENT_ACCOUNTS)
    const mzUsed = Array.from({ length: MZ_SETTLEMENT_ACCOUNTS }, () => 0)
    const zaUsed = Array.from({ length: ZA_SETTLEMENT_ACCOUNTS }, () => 0)
    for (let mz = 0; mz < 20; mz++) {
      for (let za = 0; za < 20; za++) {
        const amount = split.amountAt(mz * ZA_SETTLEMENT_ACCOUNTS + za)
        mzUsed[mz] += amount
        zaUsed[za] += amount
      }
    }
    assert.equal(
      mzUsed.reduce((sum, amount) => sum + amount, 0),
      100
    )
    assert.ok(mzUsed.every((amount) => amount <= 10 + 1e-9))
    assert.ok(zaUsed.every((amount) => amount <= 10 + 1e-9))
  })

  it('accepts ongoing masked rail data and rejects a full account number', () => {
    const account = receiveMaskedRail({
      country: 'MZ',
      bankId: 'fnb_mz',
      holderId: 'h1',
      unitId: 'u1',
      subAccount: 1,
      settlementType: 'cheque',
      last4: '2921',
      rail: 'eft',
      trust: 'verified_bank',
      observedAt: '2026-12-27T00:00:00.000Z',
    })
    assert.equal(account.last4, '2921')
    assert.equal(account.trust, 'verified_bank')
    assert.equal(observedMaskedAccounts().length, 1)
    assert.throws(() =>
      receiveMaskedRail({
        country: 'ZA',
        bankId: 'fnb_za',
        holderId: 'h1',
        unitId: 'u1',
        subAccount: 1,
        settlementType: 'transmission',
        last4: '1234567890',
        rail: 'eft',
        trust: 'operator_observation',
        observedAt: '2026-12-27T00:00:00.000Z',
      })
    )
  })
})
