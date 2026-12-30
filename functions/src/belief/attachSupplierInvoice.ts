/**
 * Ops attach a client's real supplier invoice to a payment.
 * Evidence rows stay append-only. Generated invoices can never be marked yes.
 * Approval is bound to the stored document version, payment, reviewer and time.
 */
import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { isOpsUid } from '../treasury/opsAccess'
import { CLIENT_SUPPLIER_INVOICE_COLLECTION } from '../engine/belief/collections'
import {
  checkedSupplierInvoiceOnFile,
  isSystemGeneratedInvoice,
  supplierInvoiceStoragePath,
} from './supplierInvoice'

export type ClientSupplierInvoiceRecord = {
  economicPaymentId: string
  invoiceRef: string
  generatedBySystem: boolean
  onFile: 'yes' | 'no'
  attachedBy: string
  attachedAt: string
  documentPath: string | null
  documentName: string | null
  documentVersion: string | null
  documentMd5: string | null
  documentGeneration: string | null
  checkedByPerson: boolean
  reviewedBy: string | null
  reviewedAt: string | null
}

export function markClientSupplierInvoice(input: {
  economicPaymentId: string
  invoiceRef: string
  generatedBySystem?: boolean
  invoiceId?: string | null
  attachedBy: string
  attachedAt?: string
  documentPath?: string | null
  documentName?: string | null
  documentVersion?: string | null
  documentMd5?: string | null
  documentGeneration?: string | null
  checkedByPerson?: boolean
  reviewedBy?: string | null
  reviewedAt?: string | null
}): ClientSupplierInvoiceRecord {
  const generated = isSystemGeneratedInvoice({
    invoiceId: input.invoiceId || input.invoiceRef,
    generatedBySystem: input.generatedBySystem,
  })
  const attachedAt = input.attachedAt || new Date().toISOString()
  const record: ClientSupplierInvoiceRecord = {
    economicPaymentId: input.economicPaymentId,
    invoiceRef: input.invoiceRef,
    generatedBySystem: generated,
    onFile: 'no',
    attachedBy: input.attachedBy,
    attachedAt,
    documentPath: String(input.documentPath || '').trim() || null,
    documentName: String(input.documentName || '').trim() || null,
    documentVersion: String(input.documentVersion || '').trim() || null,
    documentMd5: String(input.documentMd5 || '').trim() || null,
    documentGeneration: String(input.documentGeneration || '').trim() || null,
    checkedByPerson: input.checkedByPerson === true,
    reviewedBy: String(input.reviewedBy || input.attachedBy || '').trim() || null,
    reviewedAt: String(input.reviewedAt || attachedAt).trim() || null,
  }
  record.onFile = checkedSupplierInvoiceOnFile({ ...record, onFile: 'yes' }) === 'yes' && !generated ? 'yes' : 'no'
  return record
}

export async function saveClientSupplierInvoice(record: ClientSupplierInvoiceRecord): Promise<ClientSupplierInvoiceRecord> {
  const stored =
    record.generatedBySystem || record.onFile !== 'yes'
      ? { ...record, onFile: 'no' as const }
      : record
  await admin.firestore().collection(CLIENT_SUPPLIER_INVOICE_COLLECTION).doc(record.economicPaymentId).set(stored)
  return stored
}

export async function loadCheckedSupplierInvoices(): Promise<Record<string, 'yes' | 'no' | 'unknown'>> {
  const snap = await admin.firestore().collection(CLIENT_SUPPLIER_INVOICE_COLLECTION).get()
  const invoices: Record<string, 'yes' | 'no' | 'unknown'> = {}
  for (const doc of snap.docs) {
    invoices[doc.id] = checkedSupplierInvoiceOnFile(doc.data() as ClientSupplierInvoiceRecord)
  }
  return invoices
}

export const ops_listSpeedPayments = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
    if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
    const { loadAllRouteEvidence } = await import('./evidenceLoad')
    const { joinPaymentRecords } = await import('../engine/speed/learn')
    const evidence = (await loadAllRouteEvidence()).filter((row) => (row.channel || 'card') === 'eft')
    const invoices = await loadCheckedSupplierInvoices()
    const rows = joinPaymentRecords(evidence, invoices)
      .slice(-40)
      .reverse()
      .map((payment) => ({
        paymentId: payment.paymentId,
        pathId: payment.pathId,
        amountZar: payment.start?.requestedZar ?? payment.finish?.settledZar ?? null,
        invoiceOnFile: payment.invoiceOnFile,
        pagaCode: payment.start?.pagaCode || payment.finish?.pagaCode || payment.bankStart?.pagaCode || null,
        bankStartedAt: payment.bankStart?.clocks?.bankInstructed?.at || null,
        floatFreeAt: payment.finish?.clocks?.floatFree?.at || null,
        promisedHours: 18,
      }))
    return { rows }
  })

export const ops_attachClientSupplierInvoice = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
    if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
    const economicPaymentId = String(data?.economicPaymentId || '').trim()
    const invoiceRef = String(data?.invoiceRef || '').trim()
    const documentName = String(data?.documentName || '').trim()
    const documentVersion = String(data?.documentVersion || '').trim()
    const checkedByPerson = data?.checkedByPerson === true
    if (!economicPaymentId || !invoiceRef) {
      throw new functions.https.HttpsError('invalid-argument', 'Payment and invoice are required')
    }
    if (!documentName || !documentVersion || !checkedByPerson) {
      throw new functions.https.HttpsError(
        'failed-precondition',
        'Attach the supplier invoice document and confirm a person checked it'
      )
    }
    const documentPath = supplierInvoiceStoragePath(
      context.auth.uid,
      economicPaymentId,
      documentVersion,
      documentName
    )
    const file = admin.storage().bucket().file(documentPath)
    const [exists] = await file.exists()
    if (!exists) {
      throw new functions.https.HttpsError('failed-precondition', 'The supplier invoice document is not on file')
    }
    const [metadata] = await file.getMetadata()
    const size = Number(metadata.size || 0)
    const contentType = String(metadata.contentType || '')
    const documentMd5 = String(metadata.md5Hash || '').trim()
    const documentGeneration = String(metadata.generation || '').trim()
    if (!(size > 0) || !/^(application\/pdf|image\/(jpeg|png|webp))$/i.test(contentType)) {
      throw new functions.https.HttpsError('failed-precondition', 'The supplier invoice must be a PDF or photo')
    }
    if (!documentMd5 || !documentGeneration) {
      throw new functions.https.HttpsError('failed-precondition', 'The supplier invoice document version is missing')
    }
    const reviewedAt = new Date().toISOString()
    const record = markClientSupplierInvoice({
      economicPaymentId,
      invoiceRef,
      generatedBySystem: Boolean(data?.generatedBySystem),
      invoiceId: typeof data?.invoiceId === 'string' ? data.invoiceId : null,
      attachedBy: context.auth.uid,
      attachedAt: reviewedAt,
      documentPath,
      documentName,
      documentVersion,
      documentMd5,
      documentGeneration,
      checkedByPerson,
      reviewedBy: context.auth.uid,
      reviewedAt,
    })
    if (record.onFile !== 'yes') {
      throw new functions.https.HttpsError('failed-precondition', 'A system-generated invoice cannot be marked on file')
    }
    return saveClientSupplierInvoice(record)
  })
