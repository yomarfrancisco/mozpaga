/**
 * Server-side admin check. Ops and the routing / core-agent account are the
 * only admin identities. Callers cannot grant themselves this role.
 */
import * as functions from 'firebase-functions'
import { isOpsUid } from '../treasury/opsAccess'
import { ROUTING_ADMIN_UID } from '../routing/conversionRouter'

export function isAdminUid(uid: string | undefined | null): boolean {
  return Boolean(uid) && (isOpsUid(uid) || uid === ROUTING_ADMIN_UID)
}

export function assertAdmin(context: functions.https.CallableContext): string {
  if (!context.auth?.uid) {
    throw new functions.https.HttpsError('unauthenticated', 'Login required')
  }
  if (!isAdminUid(context.auth.uid)) {
    throw new functions.https.HttpsError('permission-denied', 'Admin only')
  }
  return context.auth.uid
}

export function refuseDisabledCallable(): never {
  throw new functions.https.HttpsError('failed-precondition', 'This function is disabled')
}
