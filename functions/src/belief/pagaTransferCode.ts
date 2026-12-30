/**
 * Short unique PAGA codes for bank transfers.
 * Live bank-instruction wording stays unchanged until that text is approved.
 */
import * as admin from 'firebase-admin'
import { randomBytes } from 'crypto'

export const PAGA_TRANSFER_CODES_COLLECTION = 'pagaTransferCodes'
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export function formatPagaTransferCode(bytes: Buffer = randomBytes(6)): string {
  let body = ''
  for (let i = 0; i < 6; i += 1) {
    body += ALPHABET[bytes[i]! % ALPHABET.length]
  }
  return `PAGA${body}`
}

export function looksLikePagaTransferCode(value: string | null | undefined): boolean {
  return /^PAGA[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(String(value || '').trim().toUpperCase())
}

export function pagaCodeFromText(value: string | null | undefined): string | null {
  const match = String(value || '')
    .toUpperCase()
    .match(/\bPAGA[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}\b/)
  return match ? match[0] : null
}

export async function allocatePagaTransferCode(input: {
  economicPaymentId: string
  kind: 'eft' | 'residual_eft'
}): Promise<string> {
  const db = admin.firestore()
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = formatPagaTransferCode()
    const ref = db.collection(PAGA_TRANSFER_CODES_COLLECTION).doc(code)
    try {
      await ref.create({
        code,
        economicPaymentId: input.economicPaymentId,
        kind: input.kind,
        createdAt: new Date().toISOString(),
      })
      return code
    } catch (error) {
      const codeName = (error as { code?: number | string }).code
      if (codeName !== 6 && codeName !== 'already-exists') throw error
    }
  }
  throw new Error('could not allocate a unique PAGA transfer code')
}

export async function lookupPagaTransferCode(code: string): Promise<{
  code: string
  economicPaymentId: string
} | null> {
  const normalised = String(code || '').trim().toUpperCase()
  if (!looksLikePagaTransferCode(normalised)) return null
  const snap = await admin.firestore().collection(PAGA_TRANSFER_CODES_COLLECTION).doc(normalised).get()
  if (!snap.exists) return null
  const economicPaymentId = String(snap.data()?.economicPaymentId || '').trim()
  if (!economicPaymentId) return null
  return { code: normalised, economicPaymentId }
}
