/**
 * Read stated decline reasons from authenticated bank events.
 * Evidence rows stay append-only; classification is applied in memory.
 */

import * as admin from 'firebase-admin'
import { withStatedDeclineReason } from '../engine/belief/declineCause'
import type { RouteEvidence } from '../engine/belief/types'

function db() {
  return admin.firestore()
}

async function reasonForEvidenceRef(evidenceRef: string): Promise<string | null> {
  const fnbById = await db().collection('bankFnbEvents').doc(evidenceRef).get()
  if (typeof fnbById.data()?.declineReason === 'string') return fnbById.data()!.declineReason
  const capitecById = await db().collection('bankCapitecEvents').doc(evidenceRef).get()
  if (typeof capitecById.data()?.declineReason === 'string') return capitecById.data()!.declineReason
  const fnb = await db().collection('bankFnbEvents').where('resendEmailId', '==', evidenceRef).limit(1).get()
  if (typeof fnb.docs[0]?.data()?.declineReason === 'string') return fnb.docs[0].data().declineReason
  const capitec = await db().collection('bankCapitecEvents').where('resendEmailId', '==', evidenceRef).limit(1).get()
  if (typeof capitec.docs[0]?.data()?.declineReason === 'string') return capitec.docs[0].data().declineReason
  return null
}

export async function attachStatedDeclineReasons(evidence: RouteEvidence[]): Promise<RouteEvidence[]> {
  const out: RouteEvidence[] = []
  for (const row of evidence) {
    if (row.kind !== 'declined' || (row.causeClass && row.causeClass !== 'unknown') || !row.evidenceRef) {
      out.push(row)
      continue
    }
    try {
      out.push(withStatedDeclineReason(row, await reasonForEvidenceRef(row.evidenceRef)))
    } catch {
      out.push(row)
    }
  }
  return out
}
