/**
 * Ops attach a client's real supplier invoice to a payment.
 * Evidence rows stay append-only. Generated invoices can never be marked yes.
 */
import * as admin from 'firebase-admin'
import * as functions from 'firebase-functions'
import { isOpsUid } from '../treasury/opsAccess'
import { CLIENT_SUPPLIER_INVOICE_COLLECTION } from '../engine/belief/collections'
import { isSystemGeneratedInvoice } from './supplierInvoice'
import { isAlreadySavedError } from './paymentClocks'

export type ClientSupplierInvoiceRecord = {
  economicPaymentId: string
  invoiceRef: string
  generatedBySystem: boolean
  onFile: 'yes' | 'no'
  attachedBy: string
  attachedAt: string
}

export function markClientSupplierInvoice(input: {
  economicPaymentId: string
  invoiceRef: string
  generatedBySystem?: boolean
  invoiceId?: string | null
  attachedBy: string
  attachedAt?: string
}): ClientSupplierInvoiceRecord {
  const generated = isSystemGeneratedInvoice({
    invoiceId: input.invoiceId || input.invoiceRef,
    generatedBySystem: input.generatedBySystem,
  })
  return {
    economicPaymentId: input.economicPaymentId,
    invoiceRef: input.invoiceRef,
    generatedBySystem: generated,
    onFile: generated ? 'no' : 'yes',
    attachedBy: input.attachedBy,
    attachedAt: input.attachedAt || new Date().toISOString(),
  }
}

export async function saveClientSupplierInvoice(record: ClientSupplierInvoiceRecord): Promise<ClientSupplierInvoiceRecord> {
  if (record.generatedBySystem || record.onFile !== 'yes') {
    const blocked = { ...record, generatedBySystem: true, onFile: 'no' as const }
    await admin.firestore().collection(CLIENT_SUPPLIER_INVOICE_COLLECTION).doc(record.economicPaymentId).set(blocked)
    return blocked
  }
  try {
    await admin.firestore().collection(CLIENT_SUPPLIER_INVOICE_COLLECTION).doc(record.economicPaymentId).create(record)
  } catch (error) {
    if (!isAlreadySavedError(error)) throw error
  }
  return record
}

export const ops_attachClientSupplierInvoice = functions
  .region('us-central1')
  .https.onCall(async (data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
    if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
    const economicPaymentId = String(data?.economicPaymentId || '').trim()
    const invoiceRef = String(data?.invoiceRef || '').trim()
    if (!economicPaymentId || !invoiceRef) {
      throw new functions.https.HttpsError('invalid-argument', 'Payment and invoice are required')
    }
    const record = markClientSupplierInvoice({
      economicPaymentId,
      invoiceRef,
      generatedBySystem: Boolean(data?.generatedBySystem),
      invoiceId: typeof data?.invoiceId === 'string' ? data.invoiceId : null,
      attachedBy: context.auth.uid,
    })
    if (record.onFile !== 'yes') {
      throw new functions.https.HttpsError('failed-precondition', 'A system-generated invoice cannot be marked on file')
    }
    return saveClientSupplierInvoice(record)
  })
