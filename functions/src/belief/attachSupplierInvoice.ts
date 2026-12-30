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

export const ops_listSpeedPayments = functions
  .region('us-central1')
  .https.onCall(async (_data, context) => {
    if (!context.auth) throw new functions.https.HttpsError('unauthenticated', 'Login required')
    if (!isOpsUid(context.auth.uid)) throw new functions.https.HttpsError('permission-denied', 'Ops only')
    const { loadAllRouteEvidence } = await import('./evidenceLoad')
    const { joinPaymentRecords } = await import('../engine/speed/learn')
    const evidence = (await loadAllRouteEvidence()).filter((row) => (row.channel || 'card') === 'eft')
    const invoicesSnap = await admin.firestore().collection(CLIENT_SUPPLIER_INVOICE_COLLECTION).get()
    const invoices: Record<string, 'yes' | 'no' | 'unknown'> = {}
    for (const doc of invoicesSnap.docs) {
      const data = doc.data() as { onFile?: 'yes' | 'no' | 'unknown'; generatedBySystem?: boolean }
      invoices[doc.id] = data.generatedBySystem ? 'no' : data.onFile || 'unknown'
    }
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
