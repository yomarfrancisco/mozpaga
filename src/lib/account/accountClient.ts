'use client'

import { getFunctions, httpsCallable } from 'firebase/functions'
import { getFirebaseApp } from '@/lib/firebase'
import { twilioSendOtp } from '@/lib/auth/twilioPhoneAuth'

function fns() {
  return getFunctions(getFirebaseApp(), 'us-central1')
}

export async function sendAccountFreshSms(phoneE164: string): Promise<void> {
  await twilioSendOtp(phoneE164)
}

export async function confirmAccountFreshSms(code: string): Promise<void> {
  const fn = httpsCallable(fns(), 'auth_twilioConfirmFreshSms')
  await fn({ code })
}

export async function saveAccountPayoutAccount(input: {
  bankName: string
  accountHolderName: string
  accountNumber: string
}): Promise<void> {
  const fn = httpsCallable(fns(), 'account_savePayoutAccount')
  await fn(input)
}

export async function saveAccountProofPhone(phoneE164: string): Promise<void> {
  const fn = httpsCallable(fns(), 'account_saveProofPhone')
  await fn({ phoneE164 })
}

export async function createAccountApiKey(): Promise<{ apiKey: string; keySuffix: string; name: string }> {
  const fn = httpsCallable(fns(), 'account_createApiKey')
  const res = await fn({})
  const data = (res.data || {}) as { apiKey?: string; keySuffix?: string; name?: string }
  if (!data.apiKey) throw new Error('Could not create key')
  return { apiKey: data.apiKey, keySuffix: data.keySuffix || data.apiKey.slice(-4), name: data.name || 'PAGA' }
}

export async function revokeAccountApiKey(): Promise<void> {
  const fn = httpsCallable(fns(), 'account_revokeApiKey')
  await fn({})
}

export async function resendAccountKycLink(): Promise<void> {
  const fn = httpsCallable(fns(), 'account_resendKycLink')
  await fn({})
}
