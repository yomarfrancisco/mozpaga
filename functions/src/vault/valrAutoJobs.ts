/**
 * Scheduled VALR automation. Secrets stay in Firebase.
 * Missing treasury signer or VALR withdraw permission leaves that leg skipped.
 */
import * as functions from 'firebase-functions'
import { defineSecret } from 'firebase-functions/params'
import * as admin from 'firebase-admin'
import { sastCycleDayKey } from './capitalOps'
import { VAULT_USDC_TREASURY } from './usdcSupplyMatch'
import { sendTreasuryUsdc } from './solanaUsdcSend'
import { buyAmountFromZar, executeAutoLeg } from './valrAuto'
import { createLiveValrExchange, keyAllowsWithdraw, publicUsdcBalances } from './valrClient'
import { matchUsdcDeposit } from './valrMatch'
import { readSolanaUsdcTransfer } from './valrSolana'
import { ensureValrConfig, FirestoreValrStore } from './valrStore'
import { returnEvidenceFromFill, saleEvidenceFromFill } from './valrTrade'
import { VALR_USDC_DEPOSIT_ADDRESS, roundUsdc } from './valrTypes'

const valrApiKey = defineSecret('VALR_API_KEY')
const valrApiSecret = defineSecret('VALR_API_SECRET')

function db() {
  return admin.firestore()
}

function liveExchange() {
  return createLiveValrExchange({
    apiKey: valrApiKey.value(),
    apiSecret: valrApiSecret.value(),
  })
}

function treasurySecret(): string {
  return String(process.env.SOLANA_TREASURY_SECRET || '').trim()
}

async function treasuryUsdc(): Promise<number> {
  const res = await fetch('https://api.mainnet-beta.solana.com', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'getTokenAccountBalance',
      params: ['3BWBdkrcQ2o51927WAniP1hSjhcaECF9px3EZcABPA74'],
    }),
  })
  const json = (await res.json()) as { result?: { value?: { uiAmountString?: string } } }
  return Number(json.result?.value?.uiAmountString || 0)
}

export async function runValrAutoCycle(nowMs = Date.now()): Promise<Record<string, unknown>> {
  const cycleDay = sastCycleDayKey(nowMs)
  const config = await ensureValrConfig()
  const skipped: string[] = []
  if (!config.autoEnabled) return { ok: true, cycleDay, skipped: ['auto_off'] }
  if (!config.tradingEnabled) skipped.push('trading_off')

  const exchange = liveExchange()
  const store = new FirestoreValrStore()
  const [balances, key] = await Promise.all([exchange.getBalances(), exchange.getKeyInfo()])
  const bookBal = publicUsdcBalances(balances)
  const cycleSnap = await db().collection('vaultCycles').doc(cycleDay).get()
  const filledUsdc = Number(cycleSnap.data()?.filledUsdc) || 0
  const evidenceRef = db().collection('vaultCycleEvidence').doc(cycleDay)
  const evidence = (await evidenceRef.get()).data() || {}

  if (config.tradingEnabled && filledUsdc >= 0.5 && bookBal.usdc < 0.5) {
    const secret = treasurySecret()
    if (!secret) skipped.push('treasury_signer_missing')
    else {
      const available = await treasuryUsdc()
      const amount = roundUsdc(Math.min(filledUsdc, available))
      if (amount >= 0.5) {
        const sent = await sendTreasuryUsdc({
          secret,
          destinationOwner: VALR_USDC_DEPOSIT_ADDRESS,
          amountUsdc: amount,
        })
        await db().collection('vaultValrTransfers').doc(`${cycleDay}-usdc-out`).set({
          cycleDay,
          kind: 'usdc-out',
          signature: sent.signature,
          amountUsdc: amount,
          updatedAtMs: Date.now(),
        })
      } else skipped.push('treasury_usdc_short')
    }
  }

  const pendingSend = await db().collection('vaultValrTransfers').doc(`${cycleDay}-usdc-out`).get()
  const sendSig = String(pendingSend.data()?.signature || '')
  if (sendSig) {
    const [deposits, chain] = await Promise.all([
      exchange.listUsdcDeposits(),
      readSolanaUsdcTransfer(sendSig),
    ])
    const match = matchUsdcDeposit({
      deposits,
      chain,
      expectedAmountUsdc: Number(pendingSend.data()?.amountUsdc) || 0,
      depositAddress: VALR_USDC_DEPOSIT_ADDRESS,
    })
    await pendingSend.ref.set({ match, updatedAtMs: Date.now() }, { merge: true })
    if (!match.matched) skipped.push('usdc_deposit_unmatched')
  }

  const sellExisting = await store.getOrder(`paga-${cycleDay}-sell`)
  if (config.tradingEnabled && !sellExisting && bookBal.usdc >= 0.5) {
    const amount = roundUsdc(Math.floor(bookBal.usdc * 10_000) / 10_000)
    const fill = await executeAutoLeg({ exchange, store, cycleDay, leg: 'sell', amountUsdc: amount })
    await evidenceRef.set({ cycleDay, sale: saleEvidenceFromFill(fill), updatedAtMs: Date.now() }, { merge: true })
  }

  const afterSell = publicUsdcBalances(await exchange.getBalances())
  const buyExisting = await store.getOrder(`paga-${cycleDay}-buy`)
  if (config.tradingEnabled && (sellExisting || evidence.sale) && !buyExisting && afterSell.zar >= 10) {
    const book = await exchange.getOrderBook()
    const ask = Number(book.Asks?.[0]?.price || 0)
    const amount = buyAmountFromZar(afterSell.zar, ask)
    if (amount >= 0.5) {
      const fill = await executeAutoLeg({ exchange, store, cycleDay, leg: 'buy', amountUsdc: amount })
      await evidenceRef.set(
        {
          cycleDay,
          return: returnEvidenceFromFill(fill, fill.orderId),
          updatedAtMs: Date.now(),
        },
        { merge: true }
      )
    }
  }

  const afterBuy = publicUsdcBalances(await exchange.getBalances())
  const buy = await store.getOrder(`paga-${cycleDay}-buy`)
  if (buy && afterBuy.usdc >= 0.5) {
    if (!keyAllowsWithdraw(key)) skipped.push('valr_withdraw_permission_missing')
    else {
      const withdrawn = await exchange.listUsdcWithdrawals()
      const already = withdrawn.find((row) => row.address === VAULT_USDC_TREASURY && Number(row.amount) > 0)
      if (!already) {
        const wd = await exchange.withdrawUsdc({
          amount: afterBuy.usdc.toFixed(6),
          address: VAULT_USDC_TREASURY,
        })
        await db().collection('vaultValrTransfers').doc(`${cycleDay}-usdc-return`).set({
          cycleDay,
          kind: 'usdc-return',
          withdrawalId: wd.id,
          amountUsdc: afterBuy.usdc,
          updatedAtMs: Date.now(),
        })
      }
    }
  }

  const secret = treasurySecret()
  if (!secret) skipped.push('user_payout_signer_missing')
  else {
    const available = await treasuryUsdc()
    for (const status of ['processing', 'scheduled'] as const) {
      const snap = await db().collectionGroup('vaultWithdrawals').where('status', '==', status).limit(10).get()
      for (const doc of snap.docs) {
        const row = doc.data()
        const amount = Number(row.amountUsdc) || 0
        const toWallet = String(row.toWallet || '')
        if (!(amount > 0) || !toWallet || available < amount) continue
        const paid = await sendTreasuryUsdc({ secret, destinationOwner: toWallet, amountUsdc: amount })
        await doc.ref.set(
          { status: 'paid', paidAtMs: Date.now(), txHash: paid.signature, updatedAtMs: Date.now() },
          { merge: true }
        )
      }
    }
  }

  const result = { ok: true, cycleDay, skipped, balances: publicUsdcBalances(await exchange.getBalances()) }
  await db().collection('vaultValrAuto').doc(cycleDay).set({ ...result, updatedAtMs: Date.now() }, { merge: true })
  return result
}

const secretRuntime = { secrets: [valrApiKey, valrApiSecret], timeoutSeconds: 180, memory: '256MB' as const }

export const vault_valrAutoCycle = functions
  .region('us-central1')
  .runWith(secretRuntime)
  .pubsub.schedule('every 5 minutes')
  .onRun(async () => {
    const out = await runValrAutoCycle()
    functions.logger.info('[vault_valrAutoCycle]', out)
    return null
  })

export const vault_valrRunAutoCycle = functions
  .region('us-central1')
  .runWith(secretRuntime)
  .https.onCall(async (_data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    return runValrAutoCycle()
  })
