import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { isOpsUid } from '../treasury/opsAccess'
import { sendTwilioSmsDetailed, resolveUserPhone, depositLandedSmsSecrets } from '../notifications/sendDepositLandedSms'
import { isInvoiceSmsUser } from './invoiceSmsSwitch'
import {
  invoiceAskAgainBody,
  invoiceReminderBody,
  reminderDue,
} from './invoiceLink'
import {
  DEPOSIT_INVOICES,
  INVOICE_LINKS,
  INVOICE_REQUESTS,
  openInvoiceRequest,
  publicLinkView,
  requestStateForUser,
  storeUploadedInvoice,
} from './invoiceStore'
import { payoutHoldReason, type PayoutAccount } from './invoicePayout'
import type { InvoiceRead } from './invoiceRead'
import { markClientSupplierInvoice, saveClientSupplierInvoice } from '../belief/attachSupplierInvoice'

function db() {
  return admin.firestore()
}

export const invoice_openLink = functions.region('us-central1').https.onCall(async (data) => {
  const token = String(data?.token || '')
  return publicLinkView(token)
})

export const invoice_upload = functions
  .region('us-central1')
  .runWith({ timeoutSeconds: 60, memory: '512MB' })
  .https.onCall(async (data) => {
    const token = String(data?.token || '')
    const fileName = String(data?.fileName || 'invoice.jpg')
    const contentType = String(data?.contentType || '')
    const base64 = String(data?.base64 || '')
    if (!base64) throw new functions.https.HttpsError('invalid-argument', 'Choose a photo or PDF.')
    const bytes = Buffer.from(base64, 'base64')
    const result = await storeUploadedInvoice({
      token,
      fileName,
      contentType,
      bytes,
      sendAnyway: data?.sendAnyway === true,
      edited: data?.edited && typeof data.edited === 'object' ? data.edited : undefined,
    })
    if (!result.ok) {
      throw new functions.https.HttpsError(
        'failed-precondition',
        result.reason === 'system_invoice'
          ? 'That file is not a supplier invoice.'
          : result.reason === 'limited'
            ? 'Please wait before sending another file.'
            : 'This link has ended.'
      )
    }
    return result
  })

export const desk_invoiceRequestState = functions.region('us-central1').https.onCall(async (_data, context) => {
  if (!context.auth?.uid) throw new functions.https.HttpsError('unauthenticated', 'Login required')
  return requestStateForUser(context.auth.uid)
})

export const desk_resendInvoiceSms = functions
  .region('us-central1')
  .runWith({ secrets: depositLandedSmsSecrets })
  .https.onCall(async (_data, context) => {
    if (!context.auth?.uid) throw new functions.https.HttpsError('unauthenticated', 'Login required')
    if (!(await isInvoiceSmsUser(context.auth.uid))) {
      throw new functions.https.HttpsError('failed-precondition', 'Invoice SMS is off')
    }
    const state = await requestStateForUser(context.auth.uid)
    if (!state.enabled || !state.request?.token) {
      throw new functions.https.HttpsError('failed-precondition', 'No invoice request')
    }
    const phone = await resolveUserPhone(context.auth.uid)
    if (!phone) throw new functions.https.HttpsError('failed-precondition', 'No phone on the account')
    const body = invoiceReminderBody(String(state.request.paymentReference || ''), String(state.request.token))
    await sendTwilioSmsDetailed(phone, body)
    return { sent: true }
  })

export const ops_listInvoiceChecks = functions.region('us-central1').https.onCall(async (_data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
  if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
  const invoices = await db().collection(DEPOSIT_INVOICES).where('checkedByPerson', '==', false).limit(40).get()
  const waiting = await db().collection(INVOICE_REQUESTS).where('handedToOps', '==', true).limit(20).get()
  const rows = []
  for (const doc of invoices.docs) {
    const data = doc.data()
    let previewUrl: string | null = null
    try {
      const [url] = await admin
        .storage()
        .bucket()
        .file(String(data.documentPath || ''))
        .getSignedUrl({ action: 'read', expires: Date.now() + 15 * 60 * 1000 })
      previewUrl = url
    } catch {
      previewUrl = null
    }
    rows.push({
      id: doc.id,
      kind: 'invoice',
      userId: data.userId,
      paymentReference: data.paymentReference,
      read: data.read || null,
      flags: data.flags || {},
      previewUrl,
      documentPath: data.documentPath,
    })
  }
  for (const doc of waiting.docs) {
    const data = doc.data()
    if (Array.isArray(data.invoiceIds) && data.invoiceIds.length) continue
    rows.push({
      id: doc.id,
      kind: 'no_reply',
      userId: data.userId,
      paymentReference: data.paymentReference,
      read: null,
      flags: { noReply: true },
      previewUrl: null,
    })
  }
  return { rows }
})

export const ops_approveDepositInvoice = functions.region('us-central1').https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
  if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
  const invoiceId = String(data?.invoiceId || '')
  const snap = await db().collection(DEPOSIT_INVOICES).doc(invoiceId).get()
  if (!snap.exists) throw new functions.https.HttpsError('not-found', 'Invoice missing')
  const inv = snap.data() || {}
  if (inv.generatedBySystem) {
    throw new functions.https.HttpsError('failed-precondition', 'A system-generated invoice cannot be marked on file')
  }
  if (data?.firstTimePaid === true && data?.phoneConfirmed !== true) {
    throw new functions.https.HttpsError('failed-precondition', 'Confirm the account by phone first')
  }
  if (data?.notOnInvoice === true && data?.linkingDocumentOnFile !== true) {
    throw new functions.https.HttpsError('failed-precondition', 'A linking document must be on file')
  }
  const reviewedAt = new Date().toISOString()
  await snap.ref.set(
    {
      checkedByPerson: true,
      reviewedBy: context.auth.uid,
      reviewedAt,
      onFile: 'yes',
      phoneConfirmed: data?.phoneConfirmed === true,
      linkingDocumentOnFile: data?.linkingDocumentOnFile === true,
    },
    { merge: true }
  )

  const paymentIds = Array.isArray(data?.economicPaymentIds) ? data.economicPaymentIds : []
  for (const paymentId of paymentIds) {
    const record = markClientSupplierInvoice({
      economicPaymentId: String(paymentId),
      invoiceRef: String(inv.invoiceNumber || invoiceId),
      generatedBySystem: false,
      attachedBy: context.auth.uid,
      documentPath: inv.documentPath,
      documentName: inv.documentName,
      documentVersion: String(inv.documentGeneration || 'v1'),
      documentMd5: inv.documentMd5,
      documentGeneration: inv.documentGeneration,
      checkedByPerson: true,
      reviewedBy: context.auth.uid,
      reviewedAt,
    })
    if (record.onFile === 'yes') await saveClientSupplierInvoice(record)
  }

  const hold = await db().collection('invoicePayoutHolds').doc(String(inv.userId)).get()
  if (hold.exists && hold.data()?.status === 'held') {
    await hold.ref.set({ status: 'released', releasedAt: reviewedAt, releasedBy: context.auth.uid }, { merge: true })
  }
  return { ok: true, reviewedBy: context.auth.uid, reviewedAt }
})

export const ops_askAgainInvoice = functions
  .region('us-central1')
  .runWith({ secrets: depositLandedSmsSecrets })
  .https.onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
    if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
    const requestId = String(data?.requestId || '')
    const reason = String(data?.reason || '').trim()
    if (!reason) throw new functions.https.HttpsError('invalid-argument', 'Give a short reason')
    const req = await db().collection(INVOICE_REQUESTS).doc(requestId).get()
    if (!req.exists) throw new functions.https.HttpsError('not-found', 'Request missing')
    const row = req.data() || {}
    const phone = await resolveUserPhone(String(row.userId || ''))
    if (phone) {
      await sendTwilioSmsDetailed(phone, invoiceAskAgainBody(String(row.paymentReference || ''), reason, String(row.token || '')))
    }
    await req.ref.set({ askAgainReason: reason, askAgainAtMs: Date.now(), status: 'waiting' }, { merge: true })
    return { sent: Boolean(phone) }
  })

export const ops_cancelInvoiceLink = functions.region('us-central1').https.onCall(async (data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
  if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
  const token = String(data?.token || '')
  await db().collection(INVOICE_LINKS).doc(token).set({ cancelled: true }, { merge: true })
  return { cancelled: true }
})

export const invoiceReminderTick = functions
  .region('us-central1')
  .runWith({ secrets: depositLandedSmsSecrets })
  .pubsub.schedule('every 15 minutes')
  .onRun(async () => {
    const snap = await db().collection(INVOICE_REQUESTS).where('status', '==', 'waiting').limit(40).get()
    const now = Date.now()
    for (const doc of snap.docs) {
      const row = doc.data()
      if (!(await isInvoiceSmsUser(String(row.userId || '')))) continue
      const due = reminderDue({
        createdAtMs: Number(row.createdAtMs || 0),
        nowMs: now,
        invoiceArrived: Array.isArray(row.invoiceIds) && row.invoiceIds.length > 0,
        reminder1Sent: row.reminder1Sent === true,
        reminder3Sent: row.reminder3Sent === true,
        handedToOps: row.handedToOps === true,
      })
      if (!due) continue
      if (due === 'ops') {
        await doc.ref.set({ handedToOps: true, status: 'ops' }, { merge: true })
        continue
      }
      const phone = await resolveUserPhone(String(row.userId || ''))
      if (phone) {
        await sendTwilioSmsDetailed(phone, invoiceReminderBody(String(row.paymentReference || ''), String(row.token || '')))
      }
      await doc.ref.set(due === 'reminder1' ? { reminder1Sent: true } : { reminder3Sent: true }, { merge: true })
    }
    return null
  })

export async function maybeHoldInvoicePayout(input: {
  userId: string
  account: PayoutAccount
}): Promise<{ hold: boolean; reason?: string }> {
  if (!(await isInvoiceSmsUser(input.userId))) return { hold: false }
  const state = await requestStateForUser(input.userId)
  if (!state.enabled || !state.request) return { hold: false }
  const reads = (state.request.reads || []) as InvoiceRead[]
  const paidSnap = await db().collection('users').doc(input.userId).collection('paidPayoutAccounts').get()
  const previouslyPaidAccounts = paidSnap.docs.map((doc) => String(doc.data().accountNumber || doc.id))
  const reason = payoutHoldReason({
    chosen: input.account,
    invoiceReads: reads,
    previouslyPaidAccounts,
  })
  if (!reason) return { hold: false }
  await db().collection('invoicePayoutHolds').doc(input.userId).set({
    userId: input.userId,
    status: 'held',
    reason,
    account: input.account,
    heldAtMs: Date.now(),
  })
  return { hold: true, reason }
}

export async function bankTransferWaitsForInvoice(userId: string): Promise<boolean> {
  if (!(await isInvoiceSmsUser(userId))) return false
  const state = await requestStateForUser(userId)
  if (!state.enabled || !state.request) return false
  return !(state.request.invoices && state.request.invoices.length)
}

export { openInvoiceRequest }
