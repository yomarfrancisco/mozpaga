import { NextRequest, NextResponse } from 'next/server'
import { getAdminAuth, getAdminDb } from '@/lib/firebaseAdmin'
import type { PublicPayoutProofRecord } from '@/lib/notifications/payoutProofModel'

export const runtime = 'nodejs'

function bad(status: number, error: string) {
  return NextResponse.json({ ok: false, error }, { status })
}

function idMatches(candidate: unknown, id: string): boolean {
  if (typeof candidate !== 'string' || !candidate) return false
  const cleaned = candidate.replace(/[^\w-]+/g, '').slice(0, 64)
  return cleaned === id || cleaned.startsWith(id) || id.startsWith(cleaned)
}

async function callerOwnsProof(uid: string, id: string): Promise<boolean> {
  const db = getAdminDb()
  const activityRef = db.collection('users').doc(uid).collection('activityEvents')
  const [eventSnap, txMatch, withdrawalSnap, txSnap, events] = await Promise.all([
    activityRef.doc(id).get(),
    activityRef.where('txId', '==', id).limit(1).get(),
    db.collection('bankWithdrawals').doc(id).get(),
    db.collection('transactions').doc(id).get(),
    activityRef.limit(200).get(),
  ])
  if (eventSnap.exists || !txMatch.empty) return true
  if (withdrawalSnap.exists && withdrawalSnap.data()?.userId === uid) return true
  const tx = txSnap.exists ? txSnap.data() : null
  if (tx && (tx.userId === uid || tx.receiverId === uid)) return true
  for (const event of events.docs) {
    if (idMatches(event.id, id)) return true
    const data = event.data() || {}
    if (idMatches(data.id, id) || idMatches(data.txId, id) || idMatches(data.paymentReference, id)) {
      return true
    }
  }
  return false
}

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || ''
    const match = authHeader.match(/^Bearer\s+(.+)$/i)
    if (!match) return bad(401, 'Login required')

    const decoded = await getAdminAuth().verifyIdToken(match[1])
    const uid = decoded.uid
    if (!uid) return bad(401, 'Login required')

    const body = (await req.json()) as Partial<PublicPayoutProofRecord>
    const id = String(body.id || '')
      .replace(/[^\w-]+/g, '')
      .slice(0, 64)
    if (!id) return bad(400, 'id required')

    const payoutAmountZar = Number(body.payoutAmountZar || 0)
    if (!(payoutAmountZar > 0)) return bad(400, 'amount required')

    const db = getAdminDb()
    const proofRef = db.collection('publicPayoutProofs').doc(id)
    const existing = await proofRef.get()
    const existingOwner = existing.exists ? existing.data()?.userId : null
    if (existingOwner && existingOwner !== uid) {
      return bad(403, 'Proof belongs to another user')
    }

    if (existingOwner !== uid && !(await callerOwnsProof(uid, id))) {
      return bad(403, 'Proof does not belong to the signed-in user')
    }

    const record: PublicPayoutProofRecord & { userId: string; updatedAtMs: number } = {
      id,
      documentNo: String(body.documentNo || id).slice(0, 40),
      statusLabel: String(body.statusLabel || 'Paid').slice(0, 24),
      payoutAmountLabel: String(body.payoutAmountLabel || '').slice(0, 40),
      payoutAmountZar,
      beneficiaryName: String(body.beneficiaryName || 'Account holder').slice(0, 120),
      payoutBankName: String(body.payoutBankName || 'Bank').slice(0, 64),
      payoutAccountLast4: (() => {
        const digits = String(body.payoutAccountLast4 || '').replace(/\D/g, '').slice(-4)
        return digits || '0000'
      })(),
      paidAtLabel: String(body.paidAtLabel || '').slice(0, 64),
      paymentReference: body.paymentReference
        ? String(body.paymentReference).slice(0, 80)
        : null,
      payinId: body.payinId ? String(body.payinId).slice(0, 16) : null,
      partNo: Math.max(1, Number(body.partNo || 1)),
      partTotal: Math.max(1, Number(body.partTotal || 1)),
      issuedAtMs: Number(body.issuedAtMs || Date.now()),
      userId: uid,
      updatedAtMs: Date.now(),
    }

    await proofRef.set(record, { merge: true })
    return NextResponse.json({ ok: true, id })
  } catch (error) {
    console.error('[payout-proof/publish]', error)
    return bad(500, error instanceof Error ? error.message : 'publish failed')
  }
}
