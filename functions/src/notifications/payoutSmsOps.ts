/**
 * Ops view of the payout SMS (/internal/releases): what was sent, what failed, and
 * the kill switch for a link. Tokens never leave the server: ops see the last 6
 * characters only, and revoke by SMS row.
 */

import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { isOpsUid } from '../treasury/opsAccess'
import { depositLandedSmsSecrets } from './sendDepositLandedSms'
import {
  PAYOUT_SMS_LOG,
  PROOF_LINKS,
  payoutSmsLogId,
  processPayoutSms,
} from './payoutPaidSms'

function db() {
  return admin.firestore()
}

function requireOps(context: functions.https.CallableContext): string {
  if (!context.auth?.uid) throw new functions.https.HttpsError('unauthenticated', 'Login required')
  if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
  return context.auth.uid
}

type LogLink = { token: string; kind: 'part' | 'combined' }

export const ops_listPayoutSms = functions.region('us-central1').https.onCall(async (_data, context) => {
  requireOps(context)
  const snap = await db().collection(PAYOUT_SMS_LOG).orderBy('createdAtMs', 'desc').limit(60).get()
  const rows = await Promise.all(
    snap.docs.map(async (d) => {
      const x = d.data() as Record<string, unknown> & { links?: LogLink[] }
      const links = Array.isArray(x.links) ? x.links : []
      const linkStates = await Promise.all(
        links.map(async (l) => {
          const ls = await db().collection(PROOF_LINKS).doc(l.token).get()
          const ld = ls.data() || {}
          return {
            kind: l.kind,
            tail: l.token.slice(-6),
            revoked: ld.revoked === true,
            lastOpenedAtMs: typeof ld.lastOpenedAtMs === 'number' ? ld.lastOpenedAtMs : null,
          }
        })
      )
      return {
        id: d.id,
        userId: x.userId,
        eventId: x.eventId,
        status: x.status,
        error: typeof x.error === 'string' ? x.error : null,
        amountZar: x.amountZar,
        partNo: x.partNo ?? null,
        partTotal: x.partTotal ?? null,
        final: x.final === true,
        segments: x.segments ?? null,
        toSuffix: x.toSuffix ?? null,
        bankName: x.bankName ?? null,
        last4: x.last4 ?? null,
        createdAtMs: x.createdAtMs,
        updatedAtMs: x.updatedAtMs,
        links: linkStates,
      }
    })
  )
  return { rows, nowMs: Date.now() }
})

/** Turn off every link made for one SMS. Idempotent. */
export const ops_revokeProofLinks = functions.region('us-central1').https.onCall(async (data, context) => {
  const actor = requireOps(context)
  const id = typeof data?.id === 'string' ? data.id : ''
  if (!id) throw new functions.https.HttpsError('invalid-argument', 'id required')
  const logSnap = await db().collection(PAYOUT_SMS_LOG).doc(id).get()
  if (!logSnap.exists) throw new functions.https.HttpsError('not-found', 'No such SMS')
  const links = ((logSnap.data() || {}).links || []) as LogLink[]
  if (!links.length) return { ok: true, revoked: 0 }
  const nowMs = Date.now()
  const batch = db().batch()
  for (const l of links) {
    batch.set(
      db().collection(PROOF_LINKS).doc(l.token),
      { revoked: true, revokedAtMs: nowMs, revokedBy: actor },
      { merge: true }
    )
  }
  await batch.commit()
  return { ok: true, revoked: links.length }
})

/**
 * Re-send an SMS that FAILED (e.g. Twilio balance). Only failed rows; a sent one is
 * never re-sent, so this cannot double-text.
 */
export const ops_resendPayoutSms = functions
  .region('us-central1')
  .runWith({ secrets: depositLandedSmsSecrets })
  .https.onCall(async (data, context) => {
    requireOps(context)
    const id = typeof data?.id === 'string' ? data.id : ''
    if (!id) throw new functions.https.HttpsError('invalid-argument', 'id required')
    const logRef = db().collection(PAYOUT_SMS_LOG).doc(id)
    const picked = await db().runTransaction(async (tx) => {
      const snap = await tx.get(logRef)
      const x = snap.data() as { userId?: string; eventId?: string; status?: string } | undefined
      if (!x?.userId || !x?.eventId) return null
      if (x.status !== 'failed') return { error: `Only failed SMS can be re-sent (this one is ${x.status}).` }
      tx.set(logRef, { status: 'sending', updatedAtMs: Date.now() }, { merge: true })
      return { userId: x.userId, eventId: x.eventId } as { userId: string; eventId: string }
    })
    if (!picked) throw new functions.https.HttpsError('not-found', 'No such SMS')
    if ('error' in picked) throw new functions.https.HttpsError('failed-precondition', picked.error)
    if (payoutSmsLogId(picked.userId, picked.eventId) !== id) {
      throw new functions.https.HttpsError('data-loss', 'Log id mismatch')
    }
    return processPayoutSms(picked.userId, picked.eventId)
  })
