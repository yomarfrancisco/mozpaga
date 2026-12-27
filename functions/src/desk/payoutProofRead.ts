/**
 * Read-only owner lookup of already published payout proofs.
 * Public fields match GET /api/public/payout-proof. Never returns userId or full account numbers.
 */
import type { Firestore } from 'firebase-admin/firestore'

export const PUBLIC_PAYOUT_PROOFS = 'publicPayoutProofs'

export type PublicPayoutProofFields = {
  id: string
  documentNo: string
  statusLabel: string
  payoutAmountLabel: string | null
  payoutAmountZar: number | null
  beneficiaryName: string | null
  payoutBankName: string | null
  payoutAccountLast4: string | null
  paidAtLabel: string | null
  paymentReference: string | null
  payinId: string | null
  partNo: number
  partTotal: number
  issuedAtMs: number | null
}

export type ProofLookupSlot = {
  status?: string | null
  amountZar?: number | null
  paidZar?: number | null
}

export type ProofLookupJourney = {
  journeyId?: string | null
  paymentReference?: string | null
  acceptedAtMs?: number | null
  acceptedAtLabel?: string | null
  complete?: boolean | null
  slots?: ProofLookupSlot[] | null
}

export type StoredPayoutProof = {
  id: string
  userId?: string | null
  paymentReference?: string | null
  partNo?: number | null
  partTotal?: number | null
  documentNo?: string | null
  statusLabel?: string | null
  payoutAmountLabel?: string | null
  payoutAmountZar?: number | null
  beneficiaryName?: string | null
  payoutBankName?: string | null
  payoutAccountLast4?: string | null
  paidAtLabel?: string | null
  payinId?: string | null
  issuedAtMs?: number | null
}

export type ProofPartStatus = 'published' | 'unpublished' | 'not_paid' | 'delayed'

export type ProofLookupStatus =
  | 'published'
  | 'unpublished'
  | 'not_paid'
  | 'delayed'
  | 'not_found'
  | 'partial'
  | 'unavailable'

export type ProofLookupPart = {
  partNo: number
  partTotal: number
  slotStatus: string | null
  amountZar: number | null
  paidZar: number | null
  proofStatus: ProofPartStatus
  proof: PublicPayoutProofFields | null
}

export type ProofLookupJourneyResult = {
  journeyId: string | null
  acceptedAtMs: number | null
  acceptedAtLabel: string | null
  complete: boolean | null
  status: ProofLookupStatus
  parts: ProofLookupPart[]
}

export type ProofLookupResult = {
  ok: true
  paymentReference: string
  partNo: number | null
  status: ProofLookupStatus
  journeyCount: number
  parts: ProofLookupPart[]
  journeys: ProofLookupJourneyResult[]
  note: string
}

const NOTE =
  'Published proofs use the same public fields as GET /api/public/payout-proof. Unpublished means the part is paid and no public proof record exists yet. get_payments does not return a proof identifier. If more than one journey shares this paymentReference, read journeys[] rather than parts[].'

export function publicPayoutProofFields(
  id: string,
  data: StoredPayoutProof | Record<string, unknown> | null | undefined,
): PublicPayoutProofFields {
  const row = (data || {}) as StoredPayoutProof
  return {
    id,
    documentNo: String(row.documentNo || id),
    statusLabel: String(row.statusLabel || 'Paid'),
    payoutAmountLabel: row.payoutAmountLabel ? String(row.payoutAmountLabel) : null,
    payoutAmountZar:
      typeof row.payoutAmountZar === 'number' && Number.isFinite(row.payoutAmountZar)
        ? row.payoutAmountZar
        : null,
    beneficiaryName: row.beneficiaryName ? String(row.beneficiaryName) : null,
    payoutBankName: row.payoutBankName ? String(row.payoutBankName) : null,
    payoutAccountLast4: row.payoutAccountLast4 ? String(row.payoutAccountLast4) : null,
    paidAtLabel: row.paidAtLabel ? String(row.paidAtLabel) : null,
    paymentReference: row.paymentReference ? String(row.paymentReference) : null,
    payinId: row.payinId ? String(row.payinId) : null,
    partNo: Math.max(1, Number(row.partNo || 1)),
    partTotal: Math.max(1, Number(row.partTotal || 1)),
    issuedAtMs:
      typeof row.issuedAtMs === 'number' && Number.isFinite(row.issuedAtMs) ? row.issuedAtMs : null,
  }
}

export function proofBelongsToOwner(
  proof: StoredPayoutProof,
  uid: string,
  ownedProofIds: Set<string>,
): boolean {
  const owner = String(proof.userId || '').trim()
  if (owner) return owner === uid
  return ownedProofIds.has(proof.id)
}

function slotFullyPaid(slot: ProofLookupSlot | undefined): boolean {
  if (!slot) return false
  if (String(slot.status || '') === 'paid') return true
  const amount = Number(slot.amountZar) || 0
  const paid = Number(slot.paidZar) || 0
  return amount > 0 && paid >= amount
}

function overallStatus(parts: ProofLookupPart[]): ProofLookupStatus {
  if (!parts.length) return 'not_found'
  const published = parts.filter((part) => part.proofStatus === 'published').length
  const unpublished = parts.filter((part) => part.proofStatus === 'unpublished').length
  const delayed = parts.filter((part) => part.proofStatus === 'delayed').length
  const notPaid = parts.filter((part) => part.proofStatus === 'not_paid').length
  if (published === parts.length) return 'published'
  if (published > 0) return 'partial'
  if (unpublished > 0 && delayed === 0 && notPaid === 0) return 'unpublished'
  if (unpublished > 0) return 'partial'
  if (delayed > 0 && notPaid === 0) return 'delayed'
  if (delayed > 0) return 'partial'
  return 'not_paid'
}

function proofMatchesReference(proof: StoredPayoutProof, paymentReference: string): boolean {
  const stored = String(proof.paymentReference || '').trim()
  return !stored || stored === paymentReference
}

function slotAmount(slot: ProofLookupSlot | undefined): number | null {
  if (!slot) return null
  if (slot.paidZar != null && Number(slot.paidZar) > 0) return Number(slot.paidZar)
  if (slot.amountZar != null && Number.isFinite(Number(slot.amountZar))) return Number(slot.amountZar)
  return null
}

function amountsClose(left: number, right: number): boolean {
  return Math.abs(left - right) < 0.02
}

function proofFitsJourney(proof: StoredPayoutProof, journey: ProofLookupJourney | null): boolean {
  if (!journey) return true
  const slots = Array.isArray(journey.slots) ? journey.slots : []
  if (!slots.length) return true
  const partNo = Math.max(1, Number(proof.partNo || 1))
  const partTotal = Math.max(1, Number(proof.partTotal || 1))
  if (partTotal !== slots.length) return false
  const expected = slotAmount(slots[partNo - 1])
  const amount =
    typeof proof.payoutAmountZar === 'number' && Number.isFinite(proof.payoutAmountZar)
      ? proof.payoutAmountZar
      : null
  if (amount != null && expected != null && !amountsClose(amount, expected)) return false
  return true
}

function partsForJourney(
  journey: ProofLookupJourney | null,
  proofs: StoredPayoutProof[],
  requestedPart: number | null,
): ProofLookupPart[] {
  const slots = Array.isArray(journey?.slots) ? journey!.slots! : []
  const partTotal = Math.max(
    slots.length || 0,
    ...proofs.map((proof) => Math.max(1, Number(proof.partTotal || 1))),
    1,
  )
  const partCount = Math.max(slots.length, proofs.length ? partTotal : 0, requestedPart || 0)
  const parts: ProofLookupPart[] = []
  for (let index = 0; index < partCount; index += 1) {
    const partNo = index + 1
    if (requestedPart != null && partNo !== requestedPart) continue
    const slot = slots[index]
    const proofRow = proofs.find((proof) => Math.max(1, Number(proof.partNo || 1)) === partNo) || null
    const paid = slotFullyPaid(slot) || Boolean(proofRow)
    const slotStatus = slot?.status ? String(slot.status) : null
    let proofStatus: ProofPartStatus = 'not_paid'
    if (proofRow) proofStatus = 'published'
    else if (paid) proofStatus = 'unpublished'
    else if (slotStatus === 'due' || slotStatus === 'moved') proofStatus = 'delayed'
    parts.push({
      partNo,
      partTotal: Math.max(partTotal, slots.length || 1),
      slotStatus,
      amountZar: slot && slot.amountZar != null ? Number(slot.amountZar) : null,
      paidZar: slot && slot.paidZar != null ? Number(slot.paidZar) : null,
      proofStatus,
      proof: proofRow ? publicPayoutProofFields(proofRow.id, proofRow) : null,
    })
  }
  return parts
}

export function assembleProofLookup(params: {
  paymentReference: string
  partNo?: number | null
  journey?: ProofLookupJourney | null
  journeys?: ProofLookupJourney[] | null
  proofs: StoredPayoutProof[]
}): ProofLookupResult {
  const paymentReference = String(params.paymentReference || '').trim()
  const requestedPart =
    params.partNo == null || !Number.isFinite(Number(params.partNo))
      ? null
      : Math.max(1, Math.floor(Number(params.partNo)))
  const journeys = (params.journeys && params.journeys.length
    ? params.journeys
    : params.journey
      ? [params.journey]
      : []
  ).filter((journey) => String(journey.paymentReference || '').trim() === paymentReference)
  const proofs = params.proofs.filter((proof) => proofMatchesReference(proof, paymentReference))

  if (!journeys.length && !proofs.length) {
    return {
      ok: true,
      paymentReference,
      partNo: requestedPart,
      status: 'not_found',
      journeyCount: 0,
      parts: [],
      journeys: [],
      note: NOTE,
    }
  }

  const journeyResults: ProofLookupJourneyResult[] = (journeys.length ? journeys : [null]).map(
    (journey) => {
      const journeyProofs =
        journeys.length > 1 ? proofs.filter((proof) => proofFitsJourney(proof, journey)) : proofs
      const parts = partsForJourney(journey, journeyProofs, requestedPart)
      return {
        journeyId: journey?.journeyId ? String(journey.journeyId) : null,
        acceptedAtMs:
          journey && typeof journey.acceptedAtMs === 'number' ? journey.acceptedAtMs : null,
        acceptedAtLabel: journey?.acceptedAtLabel ? String(journey.acceptedAtLabel) : null,
        complete: journey && typeof journey.complete === 'boolean' ? journey.complete : null,
        status: overallStatus(parts),
        parts,
      }
    },
  )
  const allParts = journeyResults.flatMap((journey) => journey.parts)

  if (requestedPart != null && !allParts.length) {
    return {
      ok: true,
      paymentReference,
      partNo: requestedPart,
      status: 'not_found',
      journeyCount: journeys.length,
      parts: [],
      journeys: [],
      note: NOTE,
    }
  }

  return {
    ok: true,
    paymentReference,
    partNo: requestedPart,
    status: overallStatus(allParts),
    journeyCount: journeys.length,
    parts: journeys.length === 1 ? journeyResults[0]?.parts || [] : [],
    journeys: journeyResults,
    note: NOTE,
  }
}

export async function loadOwnedPublishedProofs(params: {
  db: Firestore
  uid: string
  paymentReference: string
}): Promise<StoredPayoutProof[]> {
  const { db, uid, paymentReference } = params
  const ownedProofIds = new Set<string>()
  const events = await db
    .collection('users')
    .doc(uid)
    .collection('activityEvents')
    .where('paymentReference', '==', paymentReference)
    .limit(40)
    .get()
  for (const event of events.docs) {
    ownedProofIds.add(event.id.replace(/[^\w-]+/g, '').slice(0, 64))
    const txId = String(event.data()?.txId || '')
      .replace(/[^\w-]+/g, '')
      .slice(0, 64)
    if (txId) ownedProofIds.add(txId)
  }

  const byUser = await db.collection(PUBLIC_PAYOUT_PROOFS).where('userId', '==', uid).limit(100).get()
  const proofs = new Map<string, StoredPayoutProof>()
  for (const doc of byUser.docs) {
    const data = doc.data() || {}
    proofs.set(doc.id, { id: doc.id, ...data })
  }

  await Promise.all(
    [...ownedProofIds].map(async (id) => {
      if (!id || proofs.has(id)) return
      const snap = await db.collection(PUBLIC_PAYOUT_PROOFS).doc(id).get()
      if (!snap.exists) return
      proofs.set(snap.id, { id: snap.id, ...(snap.data() || {}) })
    }),
  )

  return [...proofs.values()].filter((proof) => {
    if (!proofBelongsToOwner(proof, uid, ownedProofIds)) return false
    const stored = String(proof.paymentReference || '').trim()
    if (stored) return stored === paymentReference
    return ownedProofIds.has(proof.id)
  })
}
