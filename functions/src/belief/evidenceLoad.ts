/**
 * Learning-data loads. Page the collection instead of taking an arbitrary first N.
 */
import * as admin from 'firebase-admin'
import type { RouteEvidence } from '../engine/belief/types'
import { ROUTE_EVIDENCE_COLLECTION } from '../engine/belief/collections'

const PAGE = 400

export async function loadAllRouteEvidence(): Promise<RouteEvidence[]> {
  const db = admin.firestore()
  const out: RouteEvidence[] = []
  let last: FirebaseFirestore.QueryDocumentSnapshot | null = null
  for (;;) {
    let query = db
      .collection(ROUTE_EVIDENCE_COLLECTION)
      .orderBy(admin.firestore.FieldPath.documentId())
      .limit(PAGE)
    if (last) query = query.startAfter(last)
    const snap = await query.get()
    for (const doc of snap.docs) out.push(doc.data() as RouteEvidence)
    if (snap.size < PAGE) break
    last = snap.docs[snap.docs.length - 1] || null
    if (!last) break
  }
  return out
}

export async function loadRouteEvidenceByPaymentId(economicPaymentId: string): Promise<RouteEvidence[]> {
  const id = String(economicPaymentId || '').trim()
  if (!id) return []
  const snap = await admin.firestore().collection(ROUTE_EVIDENCE_COLLECTION).where('economicPaymentId', '==', id).get()
  return snap.docs.map((doc) => doc.data() as RouteEvidence)
}

export async function loadRouteEvidenceByPagaCode(pagaCode: string): Promise<RouteEvidence[]> {
  const code = String(pagaCode || '').trim().toUpperCase()
  if (!code) return []
  const snap = await admin.firestore().collection(ROUTE_EVIDENCE_COLLECTION).where('pagaCode', '==', code).get()
  return snap.docs.map((doc) => doc.data() as RouteEvidence)
}

export async function loadRouteEvidenceByInvoiceNumber(invoiceNumber: string): Promise<RouteEvidence[]> {
  const id = String(invoiceNumber || '').trim().toUpperCase()
  if (!id) return []
  const snap = await admin.firestore().collection(ROUTE_EVIDENCE_COLLECTION).where('invoiceNumber', '==', id).get()
  return snap.docs.map((doc) => doc.data() as RouteEvidence)
}
