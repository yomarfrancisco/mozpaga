/**
 * Stable Moza pay-in reference for an order (e.g. WOLFMOZA20261214605).
 * Stamped on every residual liquid payout so the desk stream can group parts.
 */

import * as admin from 'firebase-admin'

function db(): FirebaseFirestore.Firestore {
  return admin.firestore()
}

function isSyntheticGroupId(groupId: string): boolean {
  return /^(liquid-zar-payout|liquidity-open|first-payout|routing-plan|liquid-now|payout-confirmed)/i.test(
    groupId
  )
}

/** Prefer fund_intro / fund_wire paymentReference; else any stamped payout ref. */
export async function resolveUserPaymentReference(userId: string): Promise<string | null> {
  if (!userId) return null
  const col = db().collection('users').doc(userId).collection('activityEvents')

  const fundSnap = await col
    .where('routingAction', 'in', ['fund_intro', 'fund_wire'])
    .limit(30)
    .get()
  const fundRows = fundSnap.docs
    .map((doc) => {
      const data = doc.data() || {}
      const ref = String(data.paymentReference || '').trim()
      const created = data.createdAt
      const ms =
        created && typeof created.toMillis === 'function'
          ? created.toMillis()
          : typeof created === 'number'
            ? created
            : 0
      return { ref, ms }
    })
    .filter((row) => row.ref.length >= 8)
    .sort((a, b) => b.ms - a.ms)
  if (fundRows[0]?.ref) return fundRows[0].ref

  const paidSnap = await col
    .where('routingAction', 'in', ['payout_confirmed', 'daily_liquid_zar_payout', 'routing_plan'])
    .limit(40)
    .get()
  let best: { ref: string; ms: number } | null = null
  for (const doc of paidSnap.docs) {
    const data = doc.data() || {}
    const ref = String(data.paymentReference || '').trim()
    if (ref.length < 8) continue
    const created = data.createdAt
    const ms =
      created && typeof created.toMillis === 'function'
        ? created.toMillis()
        : typeof created === 'number'
          ? created
          : 0
    if (!best || ms > best.ms) best = { ref, ms }
  }
  return best?.ref || null
}

/** Sum recorded (non-scheduled) payout ZAR for this pay-in reference. */
export async function sumPaidZarForPaymentReference(
  userId: string,
  paymentReference: string | null
): Promise<number> {
  if (!userId) return 0
  const col = db().collection('users').doc(userId).collection('activityEvents')
  const snap = await col
    .where('routingAction', 'in', ['payout_confirmed', 'daily_liquid_zar_payout'])
    .limit(80)
    .get()
  const ref = String(paymentReference || '').trim()
  let sum = 0
  for (const doc of snap.docs) {
    const data = doc.data() || {}
    if (data.payoutScheduled === true) continue
    if (/^scheduled$/i.test(String(data.deskPendingChip || ''))) continue
    const rowRef = String(data.paymentReference || '').trim()
    if (ref) {
      if (rowRef !== ref) continue
    } else {
      // No order ref yet — only count rows that also lack a synthetic-only group
      // when matching is impossible; prefer stamped refs only.
      if (!rowRef) {
        const group = String(data.groupId || doc.id)
        if (isSyntheticGroupId(group)) {
          // Still count untagged historical payouts for this user (single active order).
        }
      }
    }
    const amount = Number(data.amountValue || 0)
    if (amount > 0.005) sum += amount
  }
  return Math.round(sum * 100) / 100
}
