/**
 * Account-page actions: payout account, proof SMS number, API key, KYC resend.
 * Sensitive writes require a fresh SMS step-up from auth_twilioConfirmFreshSms.
 */

import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { FIRST_PAYOUT_DETAILS_FIELD } from '../treasury/firstPayoutFlow'
import { issueUnifiedApiKey, revokeUnifiedPairing } from '../paga/unifiedAgentCore'
import { firstFundKycSmsSecrets, resendKycInviteSms } from '../kyc/sendFirstFundKycSms'

function db() {
  return admin.firestore()
}

function looksLikeCompanyName(raw: string): boolean {
  const name = raw.trim()
  if (name.length < 3) return false
  return /\b(pty|ltd|limited|lda|inc|incorporated|cc|proprietary)\b/i.test(name)
}

function isKycApproved(data: admin.firestore.DocumentData): boolean {
  const status = String(data.kycStatus || '').toLowerCase()
  const session = String(data.kycSessionStatus || '').toLowerCase()
  return status === 'approved' || session === 'approved'
}

function isCompanyApproved(data: admin.firestore.DocumentData): boolean {
  const name = String(data.companyName || '').trim()
  return String(data.companyStatus || '').toLowerCase() === 'approved' && name.length > 0
}

function requireUid(context: functions.https.CallableContext): string {
  const uid = context.auth?.uid
  if (!uid) throw new functions.https.HttpsError('unauthenticated', 'Login required')
  return uid
}

export async function consumeFreshSms(uid: string): Promise<void> {
  const ref = db().collection('users').doc(uid).collection('accountSecurity').doc('stepUp')
  await db().runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const data = snap.data() || {}
    const untilMs = Number(data.untilMs) || 0
    if (!snap.exists || data.used === true || untilMs < Date.now()) {
      throw new functions.https.HttpsError('failed-precondition', 'Confirm a fresh SMS code first')
    }
    tx.set(ref, { used: true, usedAtMs: Date.now() }, { merge: true })
  })
}

export async function requireApprovedOperator(uid: string): Promise<admin.firestore.DocumentData> {
  const snap = await db().collection('users').doc(uid).get()
  const data = snap.data() || {}
  if (!isKycApproved(data) || !isCompanyApproved(data)) {
    throw new functions.https.HttpsError('failed-precondition', 'Account is not an approved operator yet')
  }
  return data
}

function maskAccount(accountNumber: string): string {
  const digits = accountNumber.replace(/\s/g, '')
  if (digits.length <= 4) return `··${digits}`
  return `··${digits.slice(-4)}`
}

export const account_savePayoutAccount = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const uid = requireUid(context)
    await requireApprovedOperator(uid)
    await consumeFreshSms(uid)

    const bankName = String(data?.bankName || '').trim()
    const accountHolderName = String(data?.accountHolderName || '').trim()
    const accountNumber = String(data?.accountNumber || '').replace(/\s/g, '')
    const accountType = String(data?.accountType || 'Business current').trim() || 'Business current'
    if (!bankName || !accountHolderName || !/^\d{8,16}$/.test(accountNumber)) {
      throw new functions.https.HttpsError('invalid-argument', 'Check bank, account holder, and account number.')
    }
    if (!looksLikeCompanyName(accountHolderName)) {
      throw new functions.https.HttpsError('invalid-argument', 'Must be in your company’s name.')
    }

    const userRef = db().collection('users').doc(uid)
    const zarRef = userRef.collection('wallets').doc('cashZAR')
    await zarRef.set(
      {
        [FIRST_PAYOUT_DETAILS_FIELD]: {
          bankName,
          accountHolderName,
          accountNumber,
          accountType,
          source: 'account_page',
        },
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )

    const userSnap = await userRef.get()
    const existingBanks = Array.isArray(userSnap.data()?.linkedBanks)
      ? (userSnap.data()!.linkedBanks as Array<Record<string, unknown>>)
      : []
    const nextBank = {
      id: `sa-${accountNumber.slice(-4)}-${Date.now().toString(36)}`,
      country: 'South Africa',
      bankName,
      accountHolderName,
      accountNumber,
      accountType,
      isDefault: true,
    }
    await userRef.set(
      {
        linkedBanks: [
          ...existingBanks
            .filter((bank) => String(bank.accountNumber || '') !== accountNumber)
            .map((bank) => ({ ...bank, isDefault: false })),
          nextBank,
        ],
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )

    return { ok: true, bankName, last4: accountNumber.slice(-4), bankTag: `${bankName} ${maskAccount(accountNumber)}` }
  })

export const account_saveProofPhone = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const uid = requireUid(context)
    await requireApprovedOperator(uid)
    await consumeFreshSms(uid)

    const phone = String(data?.phoneE164 || '').replace(/[^\d+]/g, '')
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      throw new functions.https.HttpsError('invalid-argument', 'Use a valid mobile number')
    }
    await db().collection('users').doc(uid).set(
      {
        proofSmsE164: phone,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
    return { ok: true, last4: phone.slice(-4) }
  })

export const account_createApiKey = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    const uid = requireUid(context)
    await requireApprovedOperator(uid)
    await consumeFreshSms(uid)
    const issued = await issueUnifiedApiKey({
      uid,
      name: typeof data?.name === 'string' ? data.name : undefined,
    })
    return { ok: true, apiKey: issued.apiKey, keySuffix: issued.keySuffix, name: issued.name }
  })

export const account_revokeApiKey = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    const uid = requireUid(context)
    await requireApprovedOperator(uid)
    await consumeFreshSms(uid)
    await revokeUnifiedPairing(uid)
    return { ok: true }
  })

export const account_resendKycLink = functions
  .region('us-central1')
  .runWith({ secrets: firstFundKycSmsSecrets, timeoutSeconds: 45, memory: '256MB' })
  .https.onCall(async (_data, context) => {
    const uid = requireUid(context)
    const result = await resendKycInviteSms(uid)
    return { ok: result.sent, skipped: result.skipped || null }
  })
