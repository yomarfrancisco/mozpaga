/**
 * Deterministic local replay of one vault capital cycle.
 * Made-up data only. No Firebase, keys, or network.
 */
import * as crypto from 'crypto'
import bs58 from 'bs58'
import {
  CAPITAL_CORRIDOR,
  commitOffered,
  emptyBuckets,
  fillOffersFifo,
  offerIdle,
  providerRewardFromMargin,
  settleCycle,
  type CapitalBuckets,
  type CapitalOffer,
} from './capitalLedger'
import {
  FALLBACK_USD_ZAR,
  demandUsdcFromDeskPlan,
} from './capitalDeskBridge'
import { spreadMznFromReserveTx, marginUsdcFromSpreadMzn } from './capitalMargin'
import {
  allocateLegFunding,
  attributeCycleMarginFromLegs,
  decideCycleRewards,
  remainingVaultZar,
} from './settlementFunding'
import {
  DESK_FLOAT_CEILING_ZAR,
  providerPoolFromVaultMargin,
  vaultAttributableMarginUsdc,
} from './vaultFloatPolicy'
import {
  VAULT_TREASURY_USDC_ATA,
  VAULT_USDC_MINT,
  VAULT_USDC_TREASURY,
  recogniseInboundUsdc,
  type ParsedUsdcTx,
} from './usdcSupplyMatch'
import {
  buildSiwsMessage,
  siwsPartsFromOrigin,
  verifyEd25519,
} from './siws'

export const REPLAY_CYCLE_DAY = '2026-12-20'
export const REPLAY_DEPOSIT_USDC = 2000
export const REPLAY_REQUEST_ZAR = 136_200
export const REPLAY_USD_ZAR = FALLBACK_USD_ZAR
export const REPLAY_USD_MZN = 64
export const REPLAY_SELL_MZN_PER_ZAR = 4.4
export const REPLAY_COST_MZN_PER_ZAR = 4.0
export const REPLAY_CYCLE_RETURN_PCT = 1
export const REPLAY_LOCK_HOURS = 18

const MANDATE = {
  maxAllocationUsdc: 5000,
  corridors: [CAPITAL_CORRIDOR],
  minReturnPct: 0,
  maxCommitmentHours: 48,
}

function ed25519FromSeed(seedByte: number): {
  address: string
  privateKey: crypto.KeyObject
} {
  const seed = Buffer.alloc(32, seedByte)
  const pkcs8 = Buffer.concat([
    Buffer.from('302e020100300506032b657004220420', 'hex'),
    seed,
  ])
  const privateKey = crypto.createPrivateKey({ key: pkcs8, format: 'der', type: 'pkcs8' })
  const publicKey = crypto.createPublicKey(privateKey)
  const spki = publicKey.export({ format: 'der', type: 'spki' }) as Buffer
  return { address: bs58.encode(spki.subarray(spki.length - 32)), privateKey }
}

function pubkeyFromSeed(seedByte: number): string {
  return bs58.encode(Buffer.alloc(32, seedByte))
}

function money(n: number, digits = 2): string {
  return n.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

function usdc(n: number): string {
  const digits = Number.isInteger(n) ? 0 : 2
  return `${money(n, digits)} USDC`
}

function zar(n: number): string {
  return `R${money(n, 2)}`
}

function creditDeposit(buckets: CapitalBuckets, amountUsdc: number): CapitalBuckets {
  const amount = Math.round(Math.max(0, amountUsdc) * 1e6) / 1e6
  return {
    ...buckets,
    suppliedUsdc: Math.round((buckets.suppliedUsdc + amount) * 1e6) / 1e6,
    idleUsdc: Math.round((buckets.idleUsdc + amount) * 1e6) / 1e6,
  }
}

function madeUpPhantomDeposit(params: {
  sender: string
  reference: string
  amountUsdc: number
}): ParsedUsdcTx {
  return {
    meta: {
      err: null,
      preTokenBalances: [
        {
          mint: VAULT_USDC_MINT,
          owner: VAULT_USDC_TREASURY,
          accountIndex: 2,
          uiTokenAmount: { uiAmount: 0, uiAmountString: '0' },
        },
      ],
      postTokenBalances: [
        {
          mint: VAULT_USDC_MINT,
          owner: VAULT_USDC_TREASURY,
          accountIndex: 2,
          uiTokenAmount: {
            uiAmount: params.amountUsdc,
            uiAmountString: String(params.amountUsdc),
          },
        },
      ],
    },
    transaction: {
      message: {
        accountKeys: [
          { pubkey: params.sender, signer: true },
          { pubkey: params.reference, signer: false },
          { pubkey: VAULT_USDC_TREASURY, signer: false },
        ],
        instructions: [
          {
            parsed: {
              type: 'transferChecked',
              info: {
                mint: VAULT_USDC_MINT,
                destination: VAULT_TREASURY_USDC_ATA,
                tokenAmount: {
                  uiAmount: params.amountUsdc,
                  uiAmountString: String(params.amountUsdc),
                },
              },
            },
          },
        ],
      },
    },
  }
}

export type ReplayResult = {
  lines: string[]
  depositUsdc: number
  recognisedUsdc: number
  filledUsdc: number
  requestZar: number
  deskFundedZar: number
  vaultFundedZar: number
  marginVaultUsdc: number
  marginDeskUsdc: number
  rewardUsdc: number
  principalReturnedUsdc: number
  idleAfterUsdc: number
}

export function replayCapitalCycle(): ReplayResult {
  const lines: string[] = []
  const say = (line: string) => {
    lines.push(line)
  }

  const provider = ed25519FromSeed(11)
  const reference = pubkeyFromSeed(22)
  const fakeSignature = 'replay-usdc-deposit-not-a-real-solana-transaction'

  say('PAGA capital cycle replay')
  say('Made-up data. Same numbers every run. No Firebase project, keys, or network.')
  say('')

  // 1. Phantom deposit — Solana transfer is simulated.
  say('Step 1. A provider deposits USDC through Phantom.')
  say('Simulated: the Solana Pay transfer. This replay does not call Solana.')
  say(`Provider wallet ${provider.address}`)
  say(`Unique transaction reference ${reference}`)
  say(`Deposit ${usdc(REPLAY_DEPOSIT_USDC)} to the PAGA treasury.`)
  say(`Made-up signature ${fakeSignature}`)
  say('')

  // 2. Recognise and reconcile with the live matcher + ledger credit/offer.
  const parsed = madeUpPhantomDeposit({
    sender: provider.address,
    reference,
    amountUsdc: REPLAY_DEPOSIT_USDC,
  })
  const recognised = recogniseInboundUsdc(parsed, {
    allowSelfFund: true,
    reference,
  })
  if (!recognised || recognised.amountUsdc !== REPLAY_DEPOSIT_USDC || !recognised.hasReference) {
    throw new Error('Deposit was not recognised from the made-up Solana Pay transaction')
  }
  let buckets = creditDeposit(emptyBuckets(), recognised.amountUsdc)
  const offered = offerIdle(buckets, recognised.amountUsdc)
  if (!offered.ok) throw new Error(offered.error)
  buckets = offered.buckets

  say('Step 2. The deposit is recognised and reconciled.')
  say(
    `The live matcher found ${usdc(recognised.amountUsdc)} on reference ${reference} from ${recognised.sender}.`
  )
  say(
    `Ledger credit: supplied ${usdc(buckets.suppliedUsdc)}, offered ${usdc(buckets.offeredUsdc)}, idle ${usdc(buckets.idleUsdc)}.`
  )
  say('')

  // 3. Owner mandate, SIWS verified locally.
  const origin = siwsPartsFromOrigin('https://www.mozpaga.xyz')
  const siwsMessage = buildSiwsMessage({
    domain: origin.domain,
    address: provider.address,
    statement: 'Approve this PAGA agent to allocate vault USDC.',
    uri: origin.uri,
    version: '1',
    chainId: 'mainnet',
    nonce: 'replaynonce0001',
    issuedAt: '2026-12-20T07:00:00.000Z',
    expirationTime: '2026-12-20T07:10:00.000Z',
  })
  const signature = bs58.encode(crypto.sign(null, Buffer.from(siwsMessage, 'utf8'), provider.privateKey))
  if (!verifyEd25519(provider.address, siwsMessage, signature)) {
    throw new Error('Owner SIWS signature did not verify')
  }
  if (recognised.amountUsdc > MANDATE.maxAllocationUsdc) {
    throw new Error('Deposit exceeds the owner mandate')
  }

  say('Step 3. An agent receives its owner\'s mandate.')
  say('Simulated: Phantom signed the SIWS challenge locally with a made-up key. No wallet app ran.')
  say(`Owner signature verified for ${provider.address}.`)
  say(
    `Mandate: max ${usdc(MANDATE.maxAllocationUsdc)}, corridor ${MANDATE.corridors.join(', ')}, min return ${MANDATE.minReturnPct}%, max commitment ${MANDATE.maxCommitmentHours}h.`
  )
  say('')

  // 4. Settlement request larger than desk float.
  const deskBookedZar = DESK_FLOAT_CEILING_ZAR
  const demand = demandUsdcFromDeskPlan(
    [{ wantZar: REPLAY_REQUEST_ZAR, bookedZar: deskBookedZar }],
    REPLAY_USD_ZAR
  )
  if (!(REPLAY_REQUEST_ZAR > DESK_FLOAT_CEILING_ZAR)) {
    throw new Error('Replay request must exceed desk float')
  }

  say('Step 4. A settlement request arrives that is larger than the desk float.')
  say(`Request ${zar(REPLAY_REQUEST_ZAR)}. Desk float ceiling ${zar(DESK_FLOAT_CEILING_ZAR)}.`)
  say(
    `Desk can book ${zar(deskBookedZar)}. Shortfall ${zar(demand.shortfallZar)} = ${usdc(demand.demandUsdc)} at ${REPLAY_USD_ZAR} ZAR per USD.`
  )
  say('')

  // 5. Residual vault USDC committed.
  const offer: CapitalOffer = {
    id: 'replay-offer-1',
    uid: 'replay-provider',
    amountUsdc: buckets.offeredUsdc,
    offeredAtMs: 1,
    corridor: CAPITAL_CORRIDOR,
    minReturnPct: MANDATE.minReturnPct,
    maxCommitmentHours: MANDATE.maxCommitmentHours,
    status: 'open',
  }
  const fills = fillOffersFifo([offer], {
    corridor: CAPITAL_CORRIDOR,
    cycleReturnPct: REPLAY_CYCLE_RETURN_PCT,
    lockHours: REPLAY_LOCK_HOURS,
    demandUsdc: demand.demandUsdc,
  })
  const filledUsdc = fills.reduce((sum, fill) => sum + fill.fillUsdc, 0)
  const committed = commitOffered(buckets, filledUsdc)
  if (!committed.ok) throw new Error(committed.error)
  buckets = committed.buckets
  const vaultZar = remainingVaultZar({
    filledUsdc,
    usdZar: REPLAY_USD_ZAR,
    vaultZarAttributedZar: 0,
  })

  say('Step 5. Residual vault USDC is committed to it.')
  say(
    `FIFO fill committed ${usdc(filledUsdc)} against demand ${usdc(demand.demandUsdc)} for cycle ${REPLAY_CYCLE_DAY}.`
  )
  say(`That commitment backs ${zar(vaultZar)} of residual settlement.`)
  say(`Position: used ${usdc(buckets.usedUsdc)}, offered ${usdc(buckets.offeredUsdc)}.`)
  say('')

  // 6. Banks settle — simulated — then Stage 1 tags the leg.
  const funding = allocateLegFunding({
    destZar: REPLAY_REQUEST_ZAR,
    userZarAlreadySettled: 0,
    remainingVaultZar: vaultZar,
    vaultCycleDay: REPLAY_CYCLE_DAY,
  })
  const leg = {
    amountZar: REPLAY_REQUEST_ZAR,
    sellRateMZNperZAR: REPLAY_SELL_MZN_PER_ZAR,
    costRateMZNperZAR: REPLAY_COST_MZN_PER_ZAR,
    floatSource: funding.floatSource,
    deskFundedZar: funding.deskFundedZar,
    vaultFundedZar: funding.vaultFundedZar,
    vaultCycleDay: funding.vaultCycleDay,
  }

  say('Step 6. The banks settle and the evidence is matched.')
  say('Simulated: bank settlement and the bank evidence file. This replay does not call a bank.')
  say(
    `Matched one reserve settlement of ${zar(REPLAY_REQUEST_ZAR)} at sell ${money(REPLAY_SELL_MZN_PER_ZAR, 1)} / cost ${money(REPLAY_COST_MZN_PER_ZAR, 1)} MZN per ZAR.`
  )
  say(
    `Leg funding: ${funding.floatSource}. Desk ${zar(funding.deskFundedZar)}. Vault ${zar(funding.vaultFundedZar)} on cycle ${funding.vaultCycleDay}.`
  )
  say('')

  // 7. Realised margin on vault-funded share.
  const evidence = attributeCycleMarginFromLegs({
    legs: [leg],
    usdMzn: REPLAY_USD_MZN,
    cycleDay: REPLAY_CYCLE_DAY,
  })
  const decision = decideCycleRewards({
    evidence,
    filledUsdc,
    usdZar: REPLAY_USD_ZAR,
  })
  const spreadMzn = spreadMznFromReserveTx(leg)
  const totalMarginUsdc = marginUsdcFromSpreadMzn(spreadMzn, REPLAY_USD_MZN)

  say('Step 7. Realised margin is attributed to the vault-funded legs.')
  say(
    `Spread ${money(spreadMzn, 2)} MZN = ${usdc(totalMarginUsdc)} at ${REPLAY_USD_MZN} MZN per USD.`
  )
  say(
    `Desk margin ${usdc(decision.marginDeskUsdc)} stays with PAGA. Vault margin ${usdc(decision.marginVaultUsdc)}.`
  )
  say(`Evidence complete: ${evidence.evidenceComplete}. Reward decision: ${decision.reason}.`)
  say('')

  // 8. Reward + principal.
  const marginVaultUsdc = vaultAttributableMarginUsdc({
    marginVaultUsdc: decision.marginVaultUsdc,
    totalVaultUsedUsdc: filledUsdc,
  })
  const rewardUsdc = providerRewardFromMargin({
    marginUsdc: marginVaultUsdc,
    usedUsdc: filledUsdc,
    totalUsedUsdc: filledUsdc,
  })
  const pool = providerPoolFromVaultMargin({ marginVaultUsdc })
  const settled = settleCycle(buckets, rewardUsdc)
  if (!settled.ok) throw new Error('Settle failed')
  buckets = settled.buckets

  say('Step 8. The provider\'s reward and principal are reconciled.')
  say(`Provider pool is 40% of vault margin: ${usdc(pool)}.`)
  say(`Principal returned ${usdc(settled.returnedToIdleUsdc)}. Reward ${usdc(rewardUsdc)}.`)
  say(
    `Idle after settle ${usdc(buckets.idleUsdc)}. Used ${usdc(buckets.usedUsdc)}. Earned today ${usdc(buckets.earnedUsdToday)}.`
  )
  say('')
  say('Replay complete.')

  return {
    lines,
    depositUsdc: REPLAY_DEPOSIT_USDC,
    recognisedUsdc: recognised.amountUsdc,
    filledUsdc,
    requestZar: REPLAY_REQUEST_ZAR,
    deskFundedZar: funding.deskFundedZar,
    vaultFundedZar: funding.vaultFundedZar,
    marginVaultUsdc: decision.marginVaultUsdc,
    marginDeskUsdc: decision.marginDeskUsdc,
    rewardUsdc,
    principalReturnedUsdc: settled.returnedToIdleUsdc,
    idleAfterUsdc: buckets.idleUsdc,
  }
}

export function formatReplayOutput(result: ReplayResult = replayCapitalCycle()): string {
  return result.lines.join('\n') + '\n'
}
