/**
 * Label Firebase hand-edits so they never train the model.
 * Does not change routing, payouts, or customer messages.
 */
import * as functions from 'firebase-functions'
import * as admin from 'firebase-admin'
import { evidenceFingerprint, FUNCTIONS_WRITER } from './paymentClocks'
import { ROUTE_EVIDENCE_COLLECTION } from '../engine/belief/collections'
import type { RouteEvidence } from '../engine/belief/types'

export const belief_labelHandEditedEvidence = functions
  .region('us-central1')
  .firestore.document(`${ROUTE_EVIDENCE_COLLECTION}/{observationId}`)
  .onWrite(async (change) => {
    if (!change.after.exists) return
    const after = change.after.data() as RouteEvidence
    if (after.recordOrigin === 'hand_edit' && after.trainEligible === false) return

    const fingerprint = evidenceFingerprint(after)
    const writtenBySystem = after.writtenBy === FUNCTIONS_WRITER
    const fingerprintMatches = !after.evidenceFingerprint || after.evidenceFingerprint === fingerprint
    if (writtenBySystem && fingerprintMatches && after.recordOrigin === 'system') return

    try {
      await change.after.ref.set(
        {
          trainEligible: false,
          recordOrigin: 'hand_edit',
          handEditedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      )
    } catch (error) {
      console.warn('[records] hand-edit label skipped', error)
    }
  })
