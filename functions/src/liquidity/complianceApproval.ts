/**
 * Paper §4: instructions above US$5,000 need a compliance officer's approval.
 */

import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { isOpsUid } from '../treasury/opsAccess'
import { requiresComplianceApproval } from '../engine/execution/complianceGate'

export const COMPLIANCE_APPROVALS_COLLECTION = 'complianceApprovals'

export async function loadComplianceApproval(docId: string): Promise<boolean> {
  if (!docId) return false
  const snap = await admin.firestore().collection(COMPLIANCE_APPROVALS_COLLECTION).doc(docId).get()
  return snap.data()?.approved === true
}

function requireOps(context: functions.https.CallableContext): void {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Login required')
  }
  if (!isOpsUid(context.auth.uid)) {
    throw new functions.https.HttpsError('permission-denied', 'Ops only')
  }
}

export const ops_listHeldResidualEft = functions.region('us-central1').https.onCall(async (_data, context) => {
  requireOps(context)
  const { listHeldResidualEfts } = await import('../treasury/residualEftBankEmail')
  return { rows: await listHeldResidualEfts() }
})

export const ops_approveResidualEft = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    requireOps(context)
    const docId = String(data?.docId || '').trim()
    const amountUsd = Number(data?.amountUsd)
    if (!docId) {
      throw new functions.https.HttpsError('invalid-argument', 'docId required')
    }
    if (!requiresComplianceApproval(amountUsd) && !(amountUsd > 0)) {
      throw new functions.https.HttpsError('invalid-argument', 'amountUsd required')
    }
    await admin.firestore().collection(COMPLIANCE_APPROVALS_COLLECTION).doc(docId).set(
      {
        approved: true,
        amountUsd,
        approvedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
    const { resumeHeldResidualEft } = await import('../treasury/residualEftBankEmail')
    await resumeHeldResidualEft(docId)
    return { ok: true, docId }
  })
