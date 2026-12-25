/**
 * Real payouts may leave the desk only against a bank-confirmed pay-in that has
 * not already been paid. Test accounts still update the live UI from console
 * edits, but never send a bank instruction or payout SMS.
 */

import * as admin from 'firebase-admin'

export type PayInRef = {
  path: string
  id: string
}

export type PayoutReleaseDecision = {
  testAccount: boolean
  allowLedgerPayout: boolean
  sendBankInstruction: boolean
  skipped?: string
  payIn?: PayInRef
}

function db() {
  return admin.firestore()
}

export async function isTestAccount(userId: string): Promise<boolean> {
  if (!userId) return false
  const snap = await db().collection('users').doc(userId).get()
  return snap.data()?.testAccount === true
}

export async function findUnusedBankConfirmedPayIn(userId: string): Promise<PayInRef | null> {
  const proofs = await db()
    .collection('users')
    .doc(userId)
    .collection('depositProofs')
    .where('status', '==', 'credited')
    .limit(25)
    .get()
  for (const doc of proofs.docs) {
    if (!doc.data()?.payoutConsumedAt) {
      return { path: doc.ref.path, id: doc.id }
    }
  }

  const events = await db()
    .collection('bankMznEvents')
    .where('matchedUserId', '==', userId)
    .limit(25)
    .get()
  for (const doc of events.docs) {
    if (!doc.data()?.payoutConsumedAt) {
      return { path: doc.ref.path, id: doc.id }
    }
  }
  return null
}

export async function payoutReleaseDecision(userId: string): Promise<PayoutReleaseDecision> {
  if (await isTestAccount(userId)) {
    return { testAccount: true, allowLedgerPayout: true, sendBankInstruction: false }
  }
  const payIn = await findUnusedBankConfirmedPayIn(userId)
  if (!payIn) {
    return {
      testAccount: false,
      allowLedgerPayout: false,
      sendBankInstruction: false,
      skipped: 'no_bank_payin',
    }
  }
  return {
    testAccount: false,
    allowLedgerPayout: true,
    sendBankInstruction: true,
    payIn,
  }
}

export async function consumeBankConfirmedPayIn(payIn: PayInRef, payoutId: string): Promise<void> {
  await db().doc(payIn.path).set(
    {
      payoutConsumedAt: Date.now(),
      payoutConsumedBy: payoutId,
    },
    { merge: true }
  )
}
