/**
 * Admin VALR callables. Secrets stay in Firebase.
 * Trading starts switched off. Each trade needs a fresh quote and an explicit OK.
 */
import * as functions from 'firebase-functions'
import { defineSecret } from 'firebase-functions/params'
import * as admin from 'firebase-admin'
import { createLiveValrExchange, keyAllowsTrade, keyAllowsWithdraw, publicUsdcBalances } from './valrClient'
import { matchUsdcDeposit, matchZarTransfer } from './valrMatch'
import { readSolanaUsdcTransfer } from './valrSolana'
import { ensureValrConfig, FirestoreValrStore } from './valrStore'
import { approveValrTrade, quoteValrTrade, returnEvidenceFromFill, saleEvidenceFromFill } from './valrTrade'
import { VALR_USDC_DEPOSIT_ADDRESS, type ValrLeg } from './valrTypes'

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

const secretRuntime = { secrets: [valrApiKey, valrApiSecret], timeoutSeconds: 60, memory: '256MB' as const }

export const vault_valrStatus = functions
  .region('us-central1')
  .runWith(secretRuntime)
  .https.onCall(async (_data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    const exchange = liveExchange()
    const [config, key, balances, address] = await Promise.all([
      ensureValrConfig(),
      exchange.getKeyInfo(),
      exchange.getBalances(),
      exchange.getUsdcDepositAddress(),
    ])
    return {
      ok: true,
      tradingEnabled: config.tradingEnabled,
      autoEnabled: config.autoEnabled,
      maxTradeZar: config.maxTradeZar,
      maxDayZar: config.maxDayZar,
      permissions: key.permissions || [],
      tradeOnly: keyAllowsTrade(key),
      canWithdraw: keyAllowsWithdraw(key),
      balances: publicUsdcBalances(balances),
      usdcDepositAddress: address.address,
      expectedUsdcDepositAddress: VALR_USDC_DEPOSIT_ADDRESS,
      custody: 'valr',
    }
  })

export const vault_valrSetTrading = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    await ensureValrConfig()
    const tradingEnabled = data?.tradingEnabled === true
    const autoEnabled = data?.autoEnabled == null ? undefined : data.autoEnabled === true
    await db().collection('vaultValrConfig').doc('current').set(
      {
        tradingEnabled,
        ...(autoEnabled == null ? {} : { autoEnabled }),
        updatedAtMs: Date.now(),
      },
      { merge: true }
    )
    return { ok: true, tradingEnabled, autoEnabled }
  })

export const vault_valrQuoteTrade = functions
  .region('us-central1')
  .runWith(secretRuntime)
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    await ensureValrConfig()
    const cycleDay = String(data?.cycleDay || '').trim()
    const leg = String(data?.leg || '').trim() as ValrLeg
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cycleDay) || (leg !== 'sell' && leg !== 'buy')) {
      throw new functions.https.HttpsError('invalid-argument', 'cycleDay and leg are required')
    }
    try {
      const quote = await quoteValrTrade({
        exchange: liveExchange(),
        store: new FirestoreValrStore(),
        cycleDay,
        leg,
        amountUsdc: Number(data?.amountUsdc),
        worstRate: Number(data?.worstRate),
      })
      return {
        ok: true,
        quoteId: quote.quoteId,
        amountUsdc: quote.amountUsdc,
        expectedRate: quote.expectedRate,
        expectedFeeZar: quote.expectedFeeZar,
        worstRate: quote.worstRate,
        notionalZar: quote.notionalZar,
        expiresAtMs: quote.expiresAtMs,
        waitForOk: true,
      }
    } catch (err) {
      throw new functions.https.HttpsError(
        'failed-precondition',
        err instanceof Error ? err.message : 'quote failed'
      )
    }
  })

export const vault_valrApproveTrade = functions
  .region('us-central1')
  .runWith(secretRuntime)
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    try {
      const fill = await approveValrTrade({
        exchange: liveExchange(),
        store: new FirestoreValrStore(),
        quoteId: String(data?.quoteId || ''),
        ok: data?.ok === true,
      })
      const quoteSnap = await db().collection('vaultValrQuotes').doc(String(data?.quoteId || '')).get()
      const quote = quoteSnap.data() || {}
      const cycleDay = String(quote.cycleDay || '')
      if (cycleDay && quote.leg === 'sell') {
        await db()
          .collection('vaultCycleEvidence')
          .doc(cycleDay)
          .set({ cycleDay, sale: saleEvidenceFromFill(fill), updatedAtMs: Date.now() }, { merge: true })
      }
      if (cycleDay && quote.leg === 'buy') {
        const zarSnap = await db().collection('vaultValrTransfers').doc(`${cycleDay}-zar-deposit`).get()
        const zar = zarSnap.data() || {}
        if (zar.match?.matched && String(zar.bankConfirmation || '').trim()) {
          await db()
            .collection('vaultCycleEvidence')
            .doc(cycleDay)
            .set(
              {
                cycleDay,
                return: returnEvidenceFromFill(fill, String(zar.bankConfirmation)),
                updatedAtMs: Date.now(),
              },
              { merge: true }
            )
        }
      }
      return { ok: true, fill }
    } catch (err) {
      throw new functions.https.HttpsError(
        'failed-precondition',
        err instanceof Error ? err.message : 'trade failed'
      )
    }
  })

export const vault_valrMatchUsdcDeposit = functions
  .region('us-central1')
  .runWith(secretRuntime)
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    const signature = String(data?.signature || '').trim()
    const expectedAmountUsdc = Number(data?.amountUsdc)
    const cycleDay = String(data?.cycleDay || '').trim()
    if (!signature || !(expectedAmountUsdc > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(cycleDay)) {
      throw new functions.https.HttpsError('invalid-argument', 'signature, amountUsdc and cycleDay are required')
    }
    const exchange = liveExchange()
    const [deposits, address, chain] = await Promise.all([
      exchange.listUsdcDeposits(),
      exchange.getUsdcDepositAddress(),
      readSolanaUsdcTransfer(signature),
    ])
    const match = matchUsdcDeposit({
      deposits,
      chain,
      expectedAmountUsdc,
      depositAddress: address.address,
    })
    await db()
      .collection('vaultValrTransfers')
      .doc(`${cycleDay}-usdc-in`)
      .set({ cycleDay, kind: 'usdc-in', signature, match, updatedAtMs: Date.now() })
    return { ok: match.matched, ...match }
  })

export const vault_valrMatchZarTransfer = functions
  .region('us-central1')
  .runWith(secretRuntime)
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    const cycleDay = String(data?.cycleDay || '').trim()
    const bankConfirmation = String(data?.bankConfirmation || '').trim()
    const amountZar = Number(data?.amountZar)
    const direction = data?.direction === 'deposit' ? 'deposit' : 'withdrawal'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cycleDay) || !bankConfirmation || !(amountZar > 0)) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'cycleDay, bankConfirmation and amountZar are required'
      )
    }
    const ledger = await liveExchange().listZarTransfers()
    const match = matchZarTransfer({ ledger, bankConfirmation, amountZar, direction })
    await db()
      .collection('vaultValrTransfers')
      .doc(`${cycleDay}-zar-${direction}`)
      .set({ cycleDay, kind: `zar-${direction}`, bankConfirmation, match, updatedAtMs: Date.now() })
    if (match.matched && direction === 'deposit') {
      const buy = await new FirestoreValrStore().getOrder(`paga-${cycleDay}-buy`)
      if (buy) {
        await db()
          .collection('vaultCycleEvidence')
          .doc(cycleDay)
          .set(
            { cycleDay, return: returnEvidenceFromFill(buy, bankConfirmation), updatedAtMs: Date.now() },
            { merge: true }
          )
      }
    }
    return { ok: match.matched, ...match }
  })
