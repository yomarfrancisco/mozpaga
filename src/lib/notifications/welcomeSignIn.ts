'use client'

import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { DESK_TEAM } from '@/lib/desk/threadModel'
import { useActivityStore } from '@/store/activity'
import type { ActivityItem } from '@/store/activity'
import { useNotificationStore } from '@/store/notifications'
import { markRoutingInstructionToasted } from '@/lib/notifications/routingToastDedupe'
import { ensurePaymentCatalog } from '@/lib/paymentCatalogClient'
import { primaryFundAccount } from '@/lib/paymentCatalogState'

/** Bumped when the Day-1 fund card identity changes (not live copy). */
export const WELCOME_PAGA_EVENT_ID = 'welcome-fund-mzn-v6'

export function fundMznAccountNumber(): string {
  return primaryFundAccount()?.nib || ''
}
export function fundMznRecipient(): string {
  return primaryFundAccount()?.recipient || ''
}
export function fundMznBank(): string {
  return primaryFundAccount()?.bankFull || ''
}

/** Short dropdown copy — keep ≤2 lines in the top toast. */
export function welcomePagaDropdownBody(): string {
  const bank = fundMznBank()
  return bank
    ? `Send MZN to ${bank}. First R10 000 instant; the rest follows in parts, at fixed times.`
    : 'Send MZN. First R10 000 instant; the rest follows in parts, at fixed times.'
}

/** @deprecated Prefer welcomePagaDropdownBody() after the payment catalog loads. */
export const WELCOME_PAGA_DROPDOWN_BODY = welcomePagaDropdownBody()

export function firstNameFromUser(params: {
  displayName?: string | null
  fullName?: string | null
  email?: string | null
  handle?: string | null
}): string {
  const fromName = String(params.fullName || params.displayName || '')
    .trim()
    .split(/\s+/)[0]
  if (fromName && !/^user$/i.test(fromName)) return fromName
  const handle = String(params.handle || '')
    .trim()
    .replace(/^@+/, '')
    .split(/[-_.]/)[0]
  if (handle && handle.length >= 2) {
    return handle.charAt(0).toUpperCase() + handle.slice(1).toLowerCase()
  }
  const emailLocal = String(params.email || '').split('@')[0]?.trim()
  if (emailLocal) {
    const token = emailLocal.split(/[._+-]/)[0] || emailLocal
    return token.charAt(0).toUpperCase() + token.slice(1).toLowerCase()
  }
  return 'there'
}

export function buildFundMznDeskSentence(firstName: string): string {
  void firstName
  return 'Fastest way in today, at live Mt/R. R10\u00a0000 is instant; the rest follows in parts, at fixed times.'
}

export function buildFundMznDeskSentencePt(firstName: string): string {
  void firstName
  return 'A via mais rápida hoje, a taxa Mt/R. R10\u00a0000 é instantâneo; o resto segue em partes, a horas fixas.'
}

/** @deprecated Prefer buildFundMznDeskSentence(firstName). */
export const FUND_MZN_DESK_SENTENCE = buildFundMznDeskSentence('there')

export const FUND_MZN_NOTE = 'We\u2019ll SMS you when it lands.'

export const FUND_MZN_NOTE_PT = 'Enviamos SMS quando chegar.'

function welcomeDoneStorageKey(uid: string): string {
  return `welcome-paga-done:${uid}`
}

function readWelcomeDone(uid: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(welcomeDoneStorageKey(uid)) === '1'
  } catch {
    return false
  }
}

function markWelcomeDone(uid: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(welcomeDoneStorageKey(uid), '1')
  } catch {
    // private mode
  }
}

function clearWelcomeDone(uid: string): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(welcomeDoneStorageKey(uid))
  } catch {
    // private mode
  }
}

/** True only for a brand-new account on this sign-in, not returning logins. */
export function isFirstSignupSession(
  user: Pick<User, 'metadata'>,
  opts?: { isNewUser?: boolean }
): boolean {
  if (opts?.isNewUser === true) return true
  const created = Date.parse(user.metadata.creationTime || '')
  const lastSignIn = Date.parse(user.metadata.lastSignInTime || '')
  if (!Number.isFinite(created) || !Number.isFinite(lastSignIn)) return false
  // creation ≈ last sign-in means this is the account's first auth session
  const sameSession = Math.abs(lastSignIn - created) < 90_000
  const recentlyCreated = Date.now() - created < 15 * 60_000
  return sameSession && recentlyCreated
}

/** Payment ref pattern: account prefix + YYYYMMDD + 3-digit sequence. */
export function buildWolfMozaPaymentReference(now = new Date()): string {
  const prefix = primaryFundAccount()?.referencePrefix || 'PAYMOZA'
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  const seq = String((Date.now() % 900) + 100)
  return `${prefix}${y}${m}${d}${seq}`
}

export type WelcomeFundPayload = {
  title: string
  deskSentence: string
  deskLedgerRows: NonNullable<ActivityItem['deskLedgerRows']>
  deskNote: string
  deskNoteAlt: string
  dropdownBody: string
  fundAccountNumber: string
  paymentReference: string
}

export function buildWelcomePagaDeskPayload(params: {
  paymentReference: string
  userEmail?: string | null
  displayName?: string | null
  fullName?: string | null
  handle?: string | null
}): WelcomeFundPayload {
  const firstName = firstNameFromUser({
    displayName: params.displayName,
    fullName: params.fullName,
    email: params.userEmail,
    handle: params.handle,
  })
  void firstName
  return {
    title: `Send MZN to ${fundMznBank()}.`,
    deskSentence: buildFundMznDeskSentence(firstName),
    deskLedgerRows: [
      {
        label: 'Recipient',
        value: fundMznRecipient(),
        valueStrong: true,
      },
      {
        label: 'Bank',
        value: fundMznBank(),
      },
      {
        label: 'NIB',
        value: fundMznAccountNumber(),
        valueStrong: true,
        copyable: true,
      },
      {
        label: 'Reference',
        value: params.paymentReference,
        valueStrong: true,
        copyable: true,
      },
    ],
    deskNote: FUND_MZN_NOTE,
    deskNoteAlt: FUND_MZN_NOTE_PT,
    dropdownBody: welcomePagaDropdownBody(),
    fundAccountNumber: fundMznAccountNumber(),
    paymentReference: params.paymentReference,
  }
}

/** @deprecated Prefer buildWelcomePagaDeskPayload — kept for older tests. */
export function buildWelcomePagaBody(params: {
  paymentReference: string
  userEmail?: string | null
}): string {
  const payload = buildWelcomePagaDeskPayload(params)
  return [
    payload.deskSentence,
    ...payload.deskLedgerRows.map((row) =>
      row.secondLine ? `${row.label}: ${row.value} (${row.secondLine})` : `${row.label}: ${row.value}`
    ),
  ].join('\n')
}

function pushLocalDeskIntro(payload: WelcomeFundPayload) {
  const createdAt = Date.now()
  useActivityStore.getState().add({
    id: WELCOME_PAGA_EVENT_ID,
    kind: 'CONVERSION_ROUTING_INSTRUCTION',
    title: payload.title,
    body: payload.deskSentence,
    deskSentence: payload.deskSentence,
    deskLedgerRows: payload.deskLedgerRows,
    deskNote: payload.deskNote,
    deskNoteAlt: payload.deskNoteAlt,
    routingAction: 'fund_intro',
    fundAccountNumber: payload.fundAccountNumber,
    paymentReference: payload.paymentReference,
    actor: {
      type: 'ai',
      name: DESK_TEAM.sam.name,
      avatarUrl: DESK_TEAM.sam.avatar,
    },
    deskSpeaker: 'sam',
    createdAt,
  })

  // Dropdown only — desk stays closed until the user opens it.
  // Mark the activity id so ActivityEventsListener does not toast the Firestore echo.
  markRoutingInstructionToasted(WELCOME_PAGA_EVENT_ID)
  useNotificationStore.getState().pushNotification({
    id: `${WELCOME_PAGA_EVENT_ID}-toast`,
    kind: 'ai_trade',
    title: payload.title,
    body: payload.dropdownBody,
    actor: {
      type: 'ai_manager',
      avatar: DESK_TEAM.sam.avatar,
      name: DESK_TEAM.sam.name,
    },
    skipActivityStore: true,
    autoDismissMs: 15000,
  })
}

/** Prevent concurrent sign-in callers from seeding two local toasts. */
let welcomeInFlight: Promise<void> | null = null
let welcomeInFlightUid: string | null = null

export type PushWelcomeOpts = {
  /** From Firebase additionalUserInfo.isNewUser when available. */
  isNewUser?: boolean
}

async function accountAlreadyHasWelcome(uid: string): Promise<boolean | null> {
  const eventRef = doc(getFirestoreDb(), 'users', uid, 'activityEvents', WELCOME_PAGA_EVENT_ID)
  try {
    const existingEvent = await getDoc(eventRef)
    return existingEvent.exists()
  } catch (error) {
    console.warn('[Welcome] Failed to check welcome post', error)
    return null
  }
}

/**
 * Once per account: Routing Manager fund intro on the desk + short toast.
 * Source of truth is Firestore for this uid (survives delete+recreate as a new uid).
 * Returning logins skip once the welcome event / flag exists — not via Auth age heuristics.
 */
export async function pushWelcomeSignInNotification(
  _titleOrOpts?: string | PushWelcomeOpts,
  maybeOpts?: PushWelcomeOpts
) {
  void _titleOrOpts
  void maybeOpts

  const user = getFirebaseAuth().currentUser
  if (!user) return
  try {
    await ensurePaymentCatalog()
  } catch (error) {
    console.warn('[Welcome] payment catalog unavailable', error)
    return
  }

  if (welcomeInFlight && welcomeInFlightUid === user.uid) {
    await welcomeInFlight
    return
  }

  // Claim the lock synchronously so popup + auth listener cannot both seed.
  welcomeInFlightUid = user.uid
  const run = (async () => {
    if (useActivityStore.getState().items.some((item) => item.id === WELCOME_PAGA_EVENT_ID)) {
      markWelcomeDone(user.uid)
      return
    }

    let already = await accountAlreadyHasWelcome(user.uid)
    if (already === null) {
      // Auth/user doc can lag right after signup — retry once before giving up.
      await new Promise((resolve) => setTimeout(resolve, 600))
      already = await accountAlreadyHasWelcome(user.uid)
    }
    if (already === true) {
      markWelcomeDone(user.uid)
      return
    }
    if (already === null) {
      // Still can't read — do not mark done; auth listener may retry after ensureUserDocument.
      return
    }

    // Stale device flag after a wiped/recreated account or failed persist — allow seed.
    if (readWelcomeDone(user.uid)) {
      clearWelcomeDone(user.uid)
    }

    const paymentReference = buildWolfMozaPaymentReference()
    let fullName: string | null = null
    let handle: string | null = null
    try {
      const profileSnap = await getDoc(doc(getFirestoreDb(), 'users', user.uid))
      const profile = profileSnap.data() || {}
      fullName = typeof profile.fullName === 'string' ? profile.fullName : null
      handle =
        typeof profile.userHandle === 'string'
          ? profile.userHandle
          : typeof profile.handle === 'string'
            ? profile.handle
            : null
    } catch {
      // Greeting still works from Auth displayName / email.
    }
    const payload = buildWelcomePagaDeskPayload({
      paymentReference,
      userEmail: user.email,
      displayName: user.displayName,
      fullName,
      handle,
    })

    pushLocalDeskIntro(payload)
    markWelcomeDone(user.uid)

    const eventRef = doc(getFirestoreDb(), 'users', user.uid, 'activityEvents', WELCOME_PAGA_EVENT_ID)
    const userRef = doc(getFirestoreDb(), 'users', user.uid)

    try {
      await setDoc(eventRef, {
        id: WELCOME_PAGA_EVENT_ID,
        kind: 'CONVERSION_ROUTING_INSTRUCTION',
        title: payload.title,
        body: payload.deskSentence,
        dropdownTitle: payload.title,
        dropdownBody: payload.dropdownBody,
        deskSentence: payload.deskSentence,
        deskLedgerRows: payload.deskLedgerRows,
        deskNote: payload.deskNote,
        deskNoteAlt: payload.deskNoteAlt,
        fundAccountNumber: payload.fundAccountNumber,
        paymentReference: payload.paymentReference,
        actorType: 'ai_manager',
        deskSpeaker: 'sam',
        routingAction: 'fund_intro',
        createdAt: serverTimestamp(),
        recordingSource: 'USER_UI',
      })
      await updateDoc(userRef, { welcomePagaIntroAt: serverTimestamp() }).catch(async () => {
        await setDoc(userRef, { welcomePagaIntroAt: serverTimestamp() }, { merge: true })
      })
    } catch (error) {
      console.warn('[Welcome] Failed to persist Routing Manager intro', error)
    }
  })()

  welcomeInFlight = run
  try {
    await run
  } finally {
    if (welcomeInFlight === run) {
      welcomeInFlight = null
      welcomeInFlightUid = null
    }
  }
}
