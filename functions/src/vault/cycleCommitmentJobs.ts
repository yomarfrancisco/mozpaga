/**
 * Scheduled publisher for closed-cycle commitments.
 * Runs independently of settlement, withdrawals, and capital recovery.
 */
import * as functions from 'firebase-functions'
import { correctSettledCycleSafe, publishQueuedCommitmentsSafe } from './cycleCommitmentOps'

export const vault_publishCycleCommitments = functions
  .region('us-central1')
  .pubsub.schedule('every 5 minutes')
  .onRun(async () => {
    const out = await publishQueuedCommitmentsSafe()
    functions.logger.info('[vault_publishCycleCommitments]', out)
    return null
  })

export const vault_runCycleCommitmentPublish = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    return publishQueuedCommitmentsSafe()
  })

export const vault_recordCycleEvidence = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    const cycleDay = String(data?.cycleDay || '').trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cycleDay)) {
      throw new functions.https.HttpsError('invalid-argument', 'cycleDay must be YYYY-MM-DD')
    }
    const row = String(data?.row || '').trim()
    const allowed = ['commit', 'sale', 'payment', 'return', 'rates']
    if (!allowed.includes(row)) {
      throw new functions.https.HttpsError('invalid-argument', 'row must be commit, sale, payment, return, or rates')
    }
    const payload = data?.evidence && typeof data.evidence === 'object' ? data.evidence : null
    if (!payload) {
      throw new functions.https.HttpsError('invalid-argument', 'evidence is required')
    }
    const admin = await import('firebase-admin')
    await admin
      .firestore()
      .collection('vaultCycleEvidence')
      .doc(cycleDay)
      .set(
        {
          cycleDay,
          [row]: payload,
          updatedAtMs: Date.now(),
        },
        { merge: true }
      )
    return { ok: true, cycleDay, row }
  })

export const vault_correctCycleCommitment = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const { assertAdmin } = await import('../admin/adminAccess')
    assertAdmin(context)
    const cycleDay = String(data?.cycleDay || '').trim()
    const correctionReason = String(data?.correctionReason || '').trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cycleDay) || !correctionReason) {
      throw new functions.https.HttpsError(
        'invalid-argument',
        'cycleDay and correctionReason are required'
      )
    }
    const marginVaultUsdc =
      data?.marginVaultUsdc == null ? undefined : Number(data.marginVaultUsdc)
    return correctSettledCycleSafe({ cycleDay, correctionReason, marginVaultUsdc })
  })
