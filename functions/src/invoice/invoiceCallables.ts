import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { isOpsUid } from '../treasury/opsAccess'
import { sendTwilioSmsDetailed, resolveUserPhone, depositLandedSmsSecrets } from '../notifications/sendDepositLandedSms'
import { invoiceAskAgainBody } from './invoiceLink'
import {
  DEPOSIT_INVOICES,
  INVOICE_LINKS,
  INVOICE_REQUESTS,
  openInvoiceRequest,
  publicLinkView,
  readUploadedInvoice,
  storeUploadedInvoice,
} from './invoiceStore'
import { markClientSupplierInvoice, saveClientSupplierInvoice } from '../belief/attachSupplierInvoice'

function db() {
  return admin.firestore()
}

function fileFromCall(data: { contentType?: unknown; base64?: unknown; fileName?: unknown }) {
  const fileName = String(data?.fileName || 'invoice.jpg')
  const contentType = String(data?.contentType || '')
  const base64 = String(data?.base64 || '')
  if (!base64) throw new functions.https.HttpsError('invalid-argument', 'Choose a photo or PDF.')
  return { fileName, contentType, bytes: Buffer.from(base64, 'base64') }
}

function throwInvoiceError(reason?: string): never {
  throw new functions.https.HttpsError(
    'failed-precondition',
    reason === 'system_invoice'
      ? 'That file is not a supplier invoice.'
      : reason === 'limited'
        ? 'Please wait before sending another file.'
        : 'This link has ended.'
  )
}

export const invoice_openLink = functions.region('us-central1').https.onCall(async (data) => {
  const token = String(data?.token || '')
  return publicLinkView(token)
})

export const invoice_read = functions
  .region('us-central1')
  .runWith({ timeoutSeconds: 60, memory: '512MB' })
  .https.onCall(async (data) => {
    const token = String(data?.token || '')
    const file = fileFromCall(data || {})
    const result = await readUploadedInvoice({
      token,
      contentType: file.contentType,
      bytes: file.bytes,
    })
    if (!result.ok) throwInvoiceError(result.reason)
    return result
  })

export const invoice_upload = functions
  .region('us-central1')
  .runWith({ timeoutSeconds: 60, memory: '512MB' })
  .https.onCall(async (data) => {
    const token = String(data?.token || '')
    const file = fileFromCall(data || {})
    const result = await storeUploadedInvoice({
      token,
      fileName: file.fileName,
      contentType: file.contentType,
      bytes: file.bytes,
      sendAnyway: data?.sendAnyway === true,
      edited: data?.edited && typeof data.edited === 'object' ? data.edited : undefined,
    })
    if (!result.ok) throwInvoiceError(result.reason)
    return result
  })

export const ops_listInvoiceChecks = functions.region('us-central1').https.onCall(async (_data, context) => {
  if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
  if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
  const invoices = await db().collection(DEPOSIT_INVOICES).where('checkedByPerson', '==', false).limit(40).get()
  const waiting = await db().collection(INVOICE_REQUESTS).where('status', '==', 'waiting').limit(20).get()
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
      requestId: data.requestId || null,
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
      requestId: doc.id,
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
  const reviewedAt = new Date().toISOString()
  await snap.ref.set(
    {
      checkedByPerson: true,
      reviewedBy: context.auth.uid,
      reviewedAt,
      onFile: 'yes',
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
  .pubsub.schedule('every 15 minutes')
  .onRun(async () => {
    return null
  })

export { openInvoiceRequest }
