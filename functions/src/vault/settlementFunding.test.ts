import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { providerRewardFromMargin } from './capitalLedger'
import { providerPoolFromVaultMargin } from './vaultFloatPolicy'
import {
  allocateLegFunding,
  attributeCycleMarginFromLegs,
  cycleDayForSettlementLeg,
  decideCycleRewards,
  tagSettlementFunding,
} from './settlementFunding'

const usdMzn = 64
const usdZar = 18.1

function zarLeg(params: {
  amountZar: number
  floatSource?: 'desk' | 'vault' | 'mixed'
  vaultFundedZar?: number
  vaultCycleDay?: string | null
  sell?: number
  cost?: number
}) {
  return {
    amountZar: params.amountZar,
    sellRateMZNperZAR: params.sell ?? 4.4,
    costRateMZNperZAR: params.cost ?? 4.0,
    floatSource: params.floatSource,
    vaultFundedZar: params.vaultFundedZar ?? (params.floatSource === 'vault' ? params.amountZar : 0),
    deskFundedZar:
      params.floatSource === 'vault'
        ? 0
        : params.amountZar - (params.vaultFundedZar ?? 0),
    vaultCycleDay: params.vaultCycleDay ?? (params.floatSource === 'vault' ? '2026-12-20' : null),
  }
}

describe('settlementFunding', () => {
  it('1. records desk float or vault USDC, and the vault cycle', () => {
    assert.deepEqual(
      tagSettlementFunding({ destZar: 80_000, vaultFundedZar: 0, vaultCycleDay: '2026-12-20' }),
      {
        floatSource: 'desk',
        deskFundedZar: 80_000,
        vaultFundedZar: 0,
        vaultCycleDay: null,
      }
    )
    assert.deepEqual(
      tagSettlementFunding({
        destZar: 20_000,
        vaultFundedZar: 20_000,
        vaultCycleDay: '2026-12-20',
      }),
      {
        floatSource: 'vault',
        deskFundedZar: 0,
        vaultFundedZar: 20_000,
        vaultCycleDay: '2026-12-20',
      }
    )
    const mixed = allocateLegFunding({
      destZar: 30_000,
      userZarAlreadySettled: 90_000,
      remainingVaultZar: 50_000,
      vaultCycleDay: '2026-12-20',
    })
    assert.equal(mixed.floatSource, 'mixed')
    assert.equal(mixed.deskFundedZar, 10_000)
    assert.equal(mixed.vaultFundedZar, 20_000)
    assert.equal(mixed.vaultCycleDay, '2026-12-20')
    // 10:00 SAST on 21 Dec is still cycle 20 Dec until 09:30? 10:00 is after 09:30 → same day.
    const morning = Date.parse('2026-12-21T07:00:00.000Z') // 09:00 SAST
    assert.equal(cycleDayForSettlementLeg(morning), '2026-12-20')
  })

  it('2. provider rewards are 40% of realised margin on vault-funded legs', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [
        zarLeg({ amountZar: 1000, floatSource: 'desk' }),
        zarLeg({ amountZar: 1000, floatSource: 'vault', vaultCycleDay: '2026-12-20' }),
      ],
    })
    // Each leg: 1000 × 0.4 = 400 MZN / 64 = 6.25 USDC
    assert.equal(evidence.marginDeskUsdc, 6.25)
    assert.equal(evidence.marginVaultUsdc, 6.25)
    const decision = decideCycleRewards({
      evidence,
      filledUsdc: 100,
      usdZar,
    })
    assert.equal(decision.reason, 'realised')
    assert.equal(decision.marginVaultUsdc, 6.25)
    const pool = providerPoolFromVaultMargin({ marginVaultUsdc: decision.marginVaultUsdc })
    assert.equal(pool, 2.5)
    assert.equal(
      providerRewardFromMargin({
        marginUsdc: decision.marginVaultUsdc,
        usedUsdc: 100,
        totalUsedUsdc: 100,
      }),
      2.5
    )
  })

  it('3. no formula stands in for realised margin', () => {
    const missing = decideCycleRewards({
      evidence: null,
      bookFailed: true,
      filledUsdc: 1000,
      usdZar,
    })
    assert.equal(missing.rewardsPending, true)
    assert.equal(missing.marginVaultUsdc, 0)
    assert.equal(missing.reason, 'evidence_missing')
    const untagged = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [{ amountZar: 1000, sellRateMZNperZAR: 4.4, costRateMZNperZAR: 4.0 }],
    })
    assert.equal(untagged.evidenceComplete, false)
    const pending = decideCycleRewards({
      evidence: untagged,
      filledUsdc: 1000,
      usdZar,
    })
    assert.equal(pending.rewardsPending, true)
    assert.equal(pending.marginVaultUsdc, 0)
  })

  it('4. missing settlement evidence leaves rewards pending', () => {
    const decision = decideCycleRewards({
      evidence: {
        evidenceComplete: false,
        missingReason: 'untagged_legs',
        txCount: 2,
        taggedCount: 0,
        vaultLegCount: 0,
        marginTotalUsdc: 0,
        marginVaultUsdc: 0,
        marginDeskUsdc: 0,
        vaultFundedZar: 0,
        spreadMzn: 0,
        realisedLoss: false,
      },
      filledUsdc: 250,
      usdZar,
    })
    assert.equal(decision.rewardsPending, true)
    assert.equal(decision.marginVaultUsdc, 0)
  })

  it('5. zero realised margin pays zero reward', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [
        zarLeg({
          amountZar: 1000,
          floatSource: 'vault',
          vaultCycleDay: '2026-12-20',
          sell: 4.0,
          cost: 4.0,
        }),
      ],
    })
    assert.equal(evidence.evidenceComplete, true)
    assert.equal(evidence.marginVaultUsdc, 0)
    const decision = decideCycleRewards({ evidence, filledUsdc: 50, usdZar })
    assert.equal(decision.rewardsPending, false)
    assert.equal(decision.reason, 'zero_margin')
    assert.equal(
      providerRewardFromMargin({
        marginUsdc: decision.marginVaultUsdc,
        usedUsdc: 50,
        totalUsedUsdc: 50,
      }),
      0
    )
  })

  it('6. USDC that was not deployed earns nothing', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [zarLeg({ amountZar: 1000, floatSource: 'desk' })],
    })
    const decision = decideCycleRewards({
      evidence,
      filledUsdc: 500,
      usdZar,
    })
    assert.equal(decision.reason, 'undeployed')
    assert.equal(decision.marginVaultUsdc, 0)
    assert.equal(decision.deployedVaultUsdc, 0)
    assert.equal(
      providerRewardFromMargin({
        marginUsdc: decision.marginVaultUsdc,
        usedUsdc: 500,
        totalUsedUsdc: 500,
      }),
      0
    )
  })

  it('does not add another cycle\'s vault margin to this cycle', () => {
    const own = zarLeg({
      amountZar: 1000,
      floatSource: 'vault',
      vaultCycleDay: '2026-12-20',
    })
    const other = zarLeg({
      amountZar: 1000,
      floatSource: 'vault',
      vaultCycleDay: '2026-12-21',
    })
    const one = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [own],
    })
    const mixed = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [own, other],
    })
    assert.equal(one.marginVaultUsdc, 6.25)
    assert.equal(mixed.marginVaultUsdc, 6.25)
    assert.equal(mixed.vaultLegCount, 1)
    assert.equal(mixed.evidenceComplete, true)
  })

  it('treats a missing cost rate as incomplete evidence, not zero margin', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [
        {
          amountZar: 1000,
          sellRateMZNperZAR: 4.4,
          floatSource: 'vault',
          vaultFundedZar: 1000,
          deskFundedZar: 0,
          vaultCycleDay: '2026-12-20',
        },
      ],
    })
    assert.equal(evidence.evidenceComplete, false)
    assert.equal(evidence.missingReason, 'incomplete_rates')
    const decision = decideCycleRewards({
      evidence,
      filledUsdc: 50,
      usdZar,
    })
    assert.equal(decision.rewardsPending, true)
    assert.equal(decision.reason, 'evidence_missing')
  })

  it('keeps rewards pending when vault capital was attributed but no vault legs were found', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [],
    })
    const decision = decideCycleRewards({
      evidence,
      filledUsdc: 500,
      usdZar,
      vaultZarAttributedZar: 10_000,
    })
    assert.equal(decision.rewardsPending, true)
    assert.equal(decision.reason, 'evidence_missing')
  })

  it('keeps rewards pending when attributed vault ZAR exceeds matching settlement evidence', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [zarLeg({ amountZar: 1000, floatSource: 'vault', vaultCycleDay: '2026-12-20' })],
    })
    assert.equal(evidence.vaultFundedZar, 1000)
    assert.equal(evidence.marginVaultUsdc, 6.25)
    const decision = decideCycleRewards({
      evidence,
      filledUsdc: 200,
      usdZar,
      vaultZarAttributedZar: 2000,
    })
    assert.equal(decision.rewardsPending, true)
    assert.equal(decision.reason, 'evidence_missing')
    assert.equal(decision.marginVaultUsdc, 0)
  })

  it('nets a profitable vault leg against a vault loss before paying rewards', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [
        zarLeg({ amountZar: 1000, floatSource: 'vault', vaultCycleDay: '2026-12-20' }),
        zarLeg({
          amountZar: 1000,
          floatSource: 'vault',
          vaultCycleDay: '2026-12-20',
          sell: 3.6,
          cost: 4.0,
        }),
      ],
    })
    assert.equal(evidence.evidenceComplete, true)
    assert.equal(evidence.marginVaultUsdc, 0)
    const decision = decideCycleRewards({
      evidence,
      filledUsdc: 200,
      usdZar,
      vaultZarAttributedZar: 2000,
    })
    assert.equal(decision.rewardsPending, false)
    assert.equal(decision.marginVaultUsdc, 0)
    assert.equal(decision.reason, 'realised_loss')
    assert.equal(
      providerRewardFromMargin({
        marginUsdc: decision.marginVaultUsdc,
        usedUsdc: 200,
        totalUsedUsdc: 200,
      }),
      0
    )
  })

  it('nets mixed desk/vault funding on the vault share of each leg', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [
        zarLeg({ amountZar: 1000, floatSource: 'vault', vaultCycleDay: '2026-12-20' }),
        zarLeg({
          amountZar: 1000,
          floatSource: 'mixed',
          vaultFundedZar: 500,
          vaultCycleDay: '2026-12-20',
          sell: 3.6,
          cost: 4.0,
        }),
      ],
    })
    // Profit +6.25 vault. Mixed loss −6.25 total, vault half −3.125.
    assert.equal(evidence.marginVaultUsdc, 3.125)
    assert.equal(evidence.marginDeskUsdc, -3.125)
    const decision = decideCycleRewards({
      evidence,
      filledUsdc: 200,
      usdZar,
      vaultZarAttributedZar: 1500,
    })
    assert.equal(decision.reason, 'realised')
    assert.equal(decision.marginVaultUsdc, 3.125)
  })

  it('pays zero on a confirmed realised loss', () => {
    const evidence = attributeCycleMarginFromLegs({
      cycleDay: '2026-12-20',
      usdMzn,
      legs: [
        zarLeg({
          amountZar: 1000,
          floatSource: 'vault',
          vaultCycleDay: '2026-12-20',
          sell: 3.9,
          cost: 4.0,
        }),
      ],
    })
    assert.equal(evidence.evidenceComplete, true)
    assert.equal(evidence.realisedLoss, true)
    const decision = decideCycleRewards({ evidence, filledUsdc: 50, usdZar })
    assert.equal(decision.rewardsPending, false)
    assert.equal(decision.reason, 'realised_loss')
    assert.equal(decision.marginVaultUsdc, evidence.marginVaultUsdc)
    assert.ok(decision.marginVaultUsdc < 0)
    assert.equal(
      providerRewardFromMargin({
        marginUsdc: decision.marginVaultUsdc,
        usedUsdc: 50,
        totalUsedUsdc: 50,
      }),
      0
    )
  })
})
