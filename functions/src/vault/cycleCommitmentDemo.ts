/**
 * Synthetic three-provider cycle used by tests and the devnet demonstration.
 * Made-up capital only. Uses the live ledger and margin-share functions.
 */
import {
  CAPITAL_CORRIDOR,
  cancelOffer,
  commitOffered,
  emptyBuckets,
  fillOffersFifo,
  offerIdle,
  providerRewardFromMargin,
  requestRedemption,
  settleCycle,
  type CapitalBuckets,
  type CapitalOffer,
} from './capitalLedger'
import { statementsFromClosedCycle, type ProviderCycleInputs } from './cycleStatement'
import type { ClosedCycleAccounting } from './cycleStatement'
import { bindingCommitmentHex, sha256 } from './cycleCommitment'

export const DEMO_CYCLE_DAY = '2026-12-21'

/** Deterministic synthetic secrets for tests. The live demo generates fresh secrets. */
export function demoBindingSecret(uid: string, cycleDay = DEMO_CYCLE_DAY): Buffer {
  return sha256(`paga.cycle.demo.binding.v1|${cycleDay}|${uid}`)
}

export function demoBindingCommitment(uid: string, cycleDay = DEMO_CYCLE_DAY): string {
  return bindingCommitmentHex(cycleDay, demoBindingSecret(uid, cycleDay))
}
export const DEMO_MARGIN_VAULT_USDC = 100
export const DEMO_CORRECTED_MARGIN_VAULT_USDC = 120
export const DEMO_DEMAND_USDC = 7000

export type DemoProviderId = 'provider-partial' | 'provider-idle' | 'provider-full'

type LiveProvider = {
  uid: DemoProviderId
  buckets: CapitalBuckets
  opening: CapitalBuckets
  committedUsdc: number
  deployedUsdc: number
  withdrawalsUsdc: number
}

function credit(amount: number): CapitalBuckets {
  const buckets = emptyBuckets()
  buckets.suppliedUsdc = amount
  buckets.idleUsdc = amount
  return buckets
}

function offerAll(buckets: CapitalBuckets, amount: number): CapitalBuckets {
  const offered = offerIdle(buckets, amount)
  if (!offered.ok) throw new Error(offered.error)
  return offered.buckets
}

export function runSyntheticClosedCycle(params?: {
  marginVaultUsdc?: number
  revision?: number
  cycleDay?: string
  bindingCommitments?: Record<string, string>
}): {
  accounting: ClosedCycleAccounting
  providers: LiveProvider[]
} {
  const marginVaultUsdc = params?.marginVaultUsdc ?? DEMO_MARGIN_VAULT_USDC
  const revision = params?.revision ?? 1
  const cycleDay = params?.cycleDay ?? DEMO_CYCLE_DAY

  const partial: LiveProvider = {
    uid: 'provider-partial',
    buckets: offerAll(credit(8000), 8000),
    opening: credit(8000),
    committedUsdc: 8000,
    deployedUsdc: 0,
    withdrawalsUsdc: 0,
  }
  const idle: LiveProvider = {
    uid: 'provider-idle',
    buckets: offerAll(credit(6000), 6000),
    opening: credit(6000),
    committedUsdc: 6000,
    deployedUsdc: 0,
    withdrawalsUsdc: 0,
  }
  const full: LiveProvider = {
    uid: 'provider-full',
    buckets: offerAll(credit(4000), 4000),
    opening: credit(4000),
    committedUsdc: 4000,
    deployedUsdc: 0,
    withdrawalsUsdc: 0,
  }

  const offers: CapitalOffer[] = [
    {
      id: 'offer-full',
      uid: full.uid,
      amountUsdc: 4000,
      offeredAtMs: 1,
      corridor: CAPITAL_CORRIDOR,
      minReturnPct: 0,
      maxCommitmentHours: 48,
      status: 'open',
    },
    {
      id: 'offer-partial',
      uid: partial.uid,
      amountUsdc: 8000,
      offeredAtMs: 2,
      corridor: CAPITAL_CORRIDOR,
      minReturnPct: 0,
      maxCommitmentHours: 48,
      status: 'open',
    },
    {
      id: 'offer-idle',
      uid: idle.uid,
      amountUsdc: 6000,
      offeredAtMs: 3,
      corridor: CAPITAL_CORRIDOR,
      minReturnPct: 0,
      maxCommitmentHours: 48,
      status: 'open',
    },
  ]
  const fills = fillOffersFifo(offers, {
    corridor: CAPITAL_CORRIDOR,
    cycleReturnPct: 1,
    lockHours: 18,
    demandUsdc: DEMO_DEMAND_USDC,
  })
  const byUid = new Map<string, LiveProvider>([
    [partial.uid, partial],
    [idle.uid, idle],
    [full.uid, full],
  ])
  for (const fill of fills) {
    const row = byUid.get(fill.offer.uid)!
    const committed = commitOffered(row.buckets, fill.fillUsdc)
    if (!committed.ok) throw new Error(committed.error)
    row.buckets = committed.buckets
    row.deployedUsdc = fill.fillUsdc
  }

  const totalDeployedUsdc = fills.reduce((s, f) => s + f.fillUsdc, 0)
  const live = [partial, idle, full]
  for (const row of live) {
    const share = providerRewardFromMargin({
      marginUsdc: marginVaultUsdc,
      usedUsdc: row.deployedUsdc,
      totalUsedUsdc: totalDeployedUsdc,
    })
    const settled = settleCycle(row.buckets, share)
    if (!settled.ok) throw new Error('settle failed')
    row.buckets = settled.buckets
    if (row.buckets.offeredUsdc > 0) {
      const cancelled = cancelOffer(row.buckets, row.buckets.offeredUsdc)
      if (!cancelled.ok) throw new Error(cancelled.error)
      row.buckets = cancelled.buckets
    }
  }

  const redeem = requestRedemption(full.buckets, 1000)
  if (!redeem.ok) throw new Error(redeem.error)
  full.buckets = redeem.buckets
  full.withdrawalsUsdc = 1000

  const providers: ProviderCycleInputs[] = live.map((row) => ({
    uid: row.uid,
    opening: row.opening,
    committedUsdc: row.committedUsdc,
    deployedUsdc: row.deployedUsdc,
    capitalReturnedUsdc: row.deployedUsdc,
    closing: row.buckets,
    withdrawalsUsdc: row.withdrawalsUsdc,
    outstandingUsdc: 0,
    providerBindingCommitment:
      params?.bindingCommitments?.[row.uid] || demoBindingCommitment(row.uid, cycleDay),
  }))

  return {
    accounting: {
      cycleDay,
      revision,
      marginVaultUsdc,
      totalDeployedUsdc,
      providers,
    },
    providers: live,
  }
}

export function demoStatements(marginVaultUsdc = DEMO_MARGIN_VAULT_USDC, revision = 1) {
  return statementsFromClosedCycle(
    runSyntheticClosedCycle({ marginVaultUsdc, revision }).accounting
  )
}
