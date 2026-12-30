/**
 * Per-user ON switch for supplier-invoice SMS.
 * Off unless `invoiceSmsSwitch/{uid}.enabled === true`.
 * Lives in its own collection so a client cannot turn it on by editing users/{uid}.
 */
import * as admin from 'firebase-admin'

export const INVOICE_SMS_SWITCH = 'invoiceSmsSwitch'

export async function isInvoiceSmsUser(userId: string): Promise<boolean> {
  if (!userId) return false
  try {
    const snap = await admin.firestore().collection(INVOICE_SMS_SWITCH).doc(userId).get()
    return snap.data()?.enabled === true
  } catch {
    return false
  }
}
