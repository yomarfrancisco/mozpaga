/** Firestore store for VALR quotes, fills, daily totals, and the trading switch. */
import * as admin from 'firebase-admin'
import {
  VALR_MAX_DAY_ZAR,
  VALR_MAX_TRADE_ZAR,
  roundZar,
  type ValrFillEvidence,
  type ValrLeg,
  type ValrQuote,
} from './valrTypes'
import type { ValrConfig, ValrStore } from './valrTrade'

function db() {
  return admin.firestore()
}

export class FirestoreValrStore implements ValrStore {
  async getConfig(): Promise<ValrConfig> {
    const snap = await db().collection('vaultValrConfig').doc('current').get()
    const data = snap.data() || {}
    return {
      tradingEnabled: data.tradingEnabled === true,
      autoEnabled: data.autoEnabled === true,
      maxTradeZar: Number(data.maxTradeZar) > 0 ? Number(data.maxTradeZar) : VALR_MAX_TRADE_ZAR,
      maxDayZar: Number(data.maxDayZar) > 0 ? Number(data.maxDayZar) : VALR_MAX_DAY_ZAR,
    }
  }

  async saveQuote(quote: ValrQuote): Promise<void> {
    await db().collection('vaultValrQuotes').doc(quote.quoteId).set(quote)
  }

  async getQuote(quoteId: string): Promise<ValrQuote | null> {
    const snap = await db().collection('vaultValrQuotes').doc(quoteId).get()
    return snap.exists ? (snap.data() as ValrQuote) : null
  }

  async getOrder(customerOrderId: string): Promise<ValrFillEvidence | null> {
    const snap = await db().collection('vaultValrOrders').doc(customerOrderId).get()
    return snap.exists ? (snap.data() as ValrFillEvidence) : null
  }

  async saveOrder(
    fill: ValrFillEvidence & { cycleDay: string; leg: ValrLeg; notionalZar: number }
  ): Promise<void> {
    await db().collection('vaultValrOrders').doc(fill.customerOrderId).set(fill)
  }

  async dayNotionalZar(sastDay: string): Promise<number> {
    const snap = await db().collection('vaultValrDayTotals').doc(sastDay).get()
    return Number(snap.data()?.notionalZar || 0)
  }

  async addDayNotional(sastDay: string, amountZar: number): Promise<void> {
    const ref = db().collection('vaultValrDayTotals').doc(sastDay)
    await db().runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      const current = Number(snap.data()?.notionalZar || 0)
      tx.set(ref, { sastDay, notionalZar: roundZar(current + amountZar), updatedAtMs: Date.now() })
    })
  }
}

export async function ensureValrConfig(): Promise<ValrConfig> {
  const ref = db().collection('vaultValrConfig').doc('current')
  const snap = await ref.get()
  if (!snap.exists) {
    const config = {
      tradingEnabled: false,
      autoEnabled: false,
      maxTradeZar: VALR_MAX_TRADE_ZAR,
      maxDayZar: VALR_MAX_DAY_ZAR,
      usdcDepositAddress: '3aYX1JfgWRX7U5Q8Wy7Sw6FfM3k9fDHq4QPuZJXY6zZM',
      custody: 'valr',
    }
    await ref.set(config)
    return { ...config }
  }
  const store = new FirestoreValrStore()
  return store.getConfig()
}
