/**
 * Server-side default wallet seed. The website may read wallets; only the
 * server or the Firebase console may create or change them.
 */

import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'

const DEFAULT_WALLETS = [
  { walletId: 'cashZAR', kind: 'cash', displayCurrency: 'ZAR', fiatBalance: 0, usdtBalance: 0, apy: 9.38 },
  { walletId: 'cashMZN', kind: 'cash', displayCurrency: 'MZN', fiatBalance: 0, usdtBalance: 0, apy: 9.38 },
  { walletId: 'cashZWD', kind: 'cash', displayCurrency: 'ZWD', fiatBalance: 0, usdtBalance: 0, apy: 9.38 },
  { walletId: 'btc', kind: 'crypto', displayCurrency: 'BTC', fiatBalance: 0, usdtBalance: 0, apy: 0 },
  { walletId: 'eth', kind: 'crypto', displayCurrency: 'ETH', fiatBalance: 0, usdtBalance: 0, apy: 0 },
  { walletId: 'earnings', kind: 'earnings', displayCurrency: 'ZAR', fiatBalance: 0, usdtBalance: 0, apy: 9.38 },
] as const

function db() {
  return admin.firestore()
}

/** Create missing default wallets. Never overwrite an existing wallet or balance. */
export async function ensureDefaultWalletsForUid(uid: string): Promise<{ seeded: boolean }> {
  const col = db().collection('users').doc(uid).collection('wallets')
  const existing = await col.limit(1).get()
  if (!existing.empty) return { seeded: false }

  const now = admin.firestore.FieldValue.serverTimestamp()
  const batch = db().batch()
  for (const wallet of DEFAULT_WALLETS) {
    batch.set(col.doc(wallet.walletId), {
      ...wallet,
      createdAt: now,
      updatedAt: now,
    })
  }
  await batch.commit()
  return { seeded: true }
}

export const wallets_ensureMine = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    if (!context.auth?.uid) {
      throw new functions.https.HttpsError('unauthenticated', 'Login required')
    }
    return ensureDefaultWalletsForUid(context.auth.uid)
  })
