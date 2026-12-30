/**
 * Store client supplier invoices against the deposit.
 * Existing clientSupplierInvoices records (one per bank payment) stay as they are.
 * Reading never writes onFile: yes.
 */
import * as admin from 'firebase-admin'
import { safeInvoicePathPart } from '../belief/supplierInvoice'
import { isInvoiceSmsUser } from './invoiceSmsSwitch'
import {
  INVOICE_LINK_TTL_MS,
  INVOICE_OPEN_LIMIT,
  INVOICE_UPLOAD_LIMIT,
  invoiceLinkUrl,
  invoiceSmsBody,
  linkIsLive,
  newInvoiceToken,
  rateLimitHit,
  type LinkState,
} from './invoiceLink'
import { parseInvoiceText, refuseSystemWrittenInvoice, type InvoiceRead } from './invoiceRead'
import { duplicateInvoiceNumber } from './invoicePayout'

export const INVOICE_REQUESTS = 'supplierInvoiceRequests'
export const INVOICE_LINKS = 'supplierInvoiceLinks'
export const DEPOSIT_INVOICES = 'depositSupplierInvoices'

function db() {
  return admin.firestore()
}

export function depositInvoiceStoragePath(
  uid: string,
  requestId: string,
  invoiceId: string,
  page: string,
  fileName: string
): string {
  return [
    'depositSupplierInvoices',
    safeInvoicePathPart(uid, 'user', 80),
    safeInvoicePathPart(requestId, 'request', 80),
    safeInvoicePathPart(invoiceId, 'invoice', 80),
    safeInvoicePathPart(page, 'p1', 20),
    safeInvoicePathPart(fileName, 'invoice.jpg', 120),
  ].join('/')
}

export async function openInvoiceRequest(input: {
  userId: string
  creditKey: string
  amountMzn: number
  amountZar?: number | null
  paymentReference: string
}): Promise<{ requestId: string; token: string; smsBody: string } | null> {
  if (!(await isInvoiceSmsUser(input.userId))) return null
  const requestId = `${input.userId}_${input.creditKey}`.replace(/[^\w.-]+/g, '_').slice(0, 180)
  const existing = await db().collection(INVOICE_REQUESTS).doc(requestId).get()
  if (existing.exists) {
    const token = String(existing.data()?.token || '')
    if (!token) return null
    return {
      requestId,
      token,
      smsBody: invoiceSmsBody({
        amountMzn: input.amountMzn,
        paymentReference: input.paymentReference,
        token,
      }),
    }
  }
  const token = newInvoiceToken()
  const now = Date.now()
  const expiresAtMs = now + INVOICE_LINK_TTL_MS
  const batch = db().batch()
  batch.set(db().collection(INVOICE_REQUESTS).doc(requestId), {
    userId: input.userId,
    creditKey: input.creditKey,
    amountMzn: input.amountMzn,
    amountZar: input.amountZar ?? null,
    paymentReference: input.paymentReference,
    token,
    createdAtMs: now,
    expiresAtMs,
    cancelled: false,
    invoiceIds: [],
    reminder1Sent: false,
    reminder3Sent: false,
    handedToOps: false,
    status: 'waiting',
  })
  batch.set(db().collection(INVOICE_LINKS).doc(token), {
    token,
    requestId,
    userId: input.userId,
    creditKey: input.creditKey,
    expiresAtMs,
    cancelled: false,
    openCount: 0,
    uploadCount: 0,
    windowStartedAtMs: now,
  })
  await batch.commit()
  return {
    requestId,
    token,
    smsBody: invoiceSmsBody({
      amountMzn: input.amountMzn,
      paymentReference: input.paymentReference,
      token,
    }),
  }
}

export async function loadLiveLink(token: string, kind: 'open' | 'read' | 'upload'): Promise<{
  ok: boolean
  reason?: string
  link?: FirebaseFirestore.DocumentData
  request?: FirebaseFirestore.DocumentData
}> {
  const clean = String(token || '').trim()
  if (clean.length < 16) return { ok: false, reason: 'ended' }
  const linkRef = db().collection(INVOICE_LINKS).doc(clean)
  const linkSnap = await linkRef.get()
  if (!linkSnap.exists) return { ok: false, reason: 'ended' }
  const link = linkSnap.data() as LinkState & { requestId: string }
  const requestSnap = await db().collection(INVOICE_REQUESTS).doc(link.requestId).get()
  if (!requestSnap.exists) return { ok: false, reason: 'ended' }
  const request = requestSnap.data() || {}
  const createdAtMs = Number(request.createdAtMs || link.windowStartedAtMs || 0)
  const wantedExpiry = createdAtMs > 0 ? createdAtMs + INVOICE_LINK_TTL_MS : Number(link.expiresAtMs || 0)
  if (!link.cancelled && wantedExpiry > Number(link.expiresAtMs || 0)) {
    await linkRef.set({ expiresAtMs: wantedExpiry }, { merge: true })
    await requestSnap.ref.set({ expiresAtMs: wantedExpiry }, { merge: true })
    link.expiresAtMs = wantedExpiry
  }
  const live = linkIsLive(link, Date.now())
  if (!live.ok) return { ok: false, reason: 'ended' }
  const limit = kind === 'open' ? INVOICE_OPEN_LIMIT : INVOICE_UPLOAD_LIMIT
  const count =
    kind === 'open'
      ? Number(link.openCount || 0)
      : kind === 'read'
        ? Number((link as { readCount?: number }).readCount || 0)
        : Number(link.uploadCount || 0)
  const rate = rateLimitHit(count, Number(link.windowStartedAtMs || 0), Date.now(), limit)
  if (!rate.allowed) return { ok: false, reason: 'limited' }
  await linkRef.set(
    {
      ...(kind === 'open'
        ? { openCount: rate.nextCount }
        : kind === 'read'
          ? { readCount: rate.nextCount }
          : { uploadCount: rate.nextCount }),
      windowStartedAtMs: rate.nextWindowStartedAtMs,
    },
    { merge: true }
  )
  if (request.userId !== link.userId || request.creditKey !== link.creditKey) {
    return { ok: false, reason: 'ended' }
  }
  return { ok: true, link: { ...link, id: clean }, request: { ...request, id: requestSnap.id } }
}

export async function publicLinkView(token: string) {
  const loaded = await loadLiveLink(token, 'open')
  if (!loaded.ok || !loaded.request) return { ended: true as const }
  const request = loaded.request
  const invoiceIds = Array.isArray(request.invoiceIds) ? request.invoiceIds : []
  const invoices = []
  for (const id of invoiceIds) {
    const snap = await db().collection(DEPOSIT_INVOICES).doc(String(id)).get()
    if (!snap.exists) continue
    const data = snap.data() || {}
    invoices.push({
      id: snap.id,
      supplierName: data.read?.supplierName || null,
      totalZar: data.read?.totalZar || null,
      invoiceNumber: data.read?.invoiceNumber || null,
      createdAtMs: data.createdAtMs || null,
    })
  }
  return {
    ended: false as const,
    amountMzn: request.amountMzn,
    amountZar: request.amountZar,
    paymentReference: request.paymentReference,
    invoices,
  }
}

async function readBytes(bytes: Buffer, contentType: string): Promise<string> {
  if (contentType === 'application/pdf') {
    const { pdfText } = await import('../inbound/fnbPdf')
    try {
      return await pdfText(bytes)
    } catch {
      return ''
    }
  }
  const { imageText } = await import('../inbound/mznImageText')
  try {
    return await imageText(bytes)
  } catch {
    return ''
  }
}

function fileLooksValid(bytes: Buffer, contentType: string): string | null {
  if (bytes.length <= 0 || bytes.length >= 10 * 1024 * 1024) return 'size'
  if (!/^(application\/pdf|image\/(jpeg|png|webp))$/i.test(contentType)) return 'type'
  return null
}

export async function readUploadedInvoice(input: {
  token: string
  contentType: string
  bytes: Buffer
}): Promise<{
  ok: boolean
  reason?: string
  read?: InvoiceRead
  unclear?: boolean
}> {
  const loaded = await loadLiveLink(input.token, 'read')
  if (!loaded.ok || !loaded.request || !loaded.link) return { ok: false, reason: loaded.reason || 'ended' }
  const invalid = fileLooksValid(input.bytes, input.contentType)
  if (invalid) return { ok: false, reason: invalid }
  const text = await readBytes(input.bytes, input.contentType)
  if (refuseSystemWrittenInvoice({ text })) {
    return { ok: false, reason: 'system_invoice' }
  }
  const parsed = parseInvoiceText(text)
  return { ok: true, unclear: parsed.unclear, read: parsed }
}

export async function storeUploadedInvoice(input: {
  token: string
  fileName: string
  contentType: string
  bytes: Buffer
  sendAnyway?: boolean
  edited?: Partial<InvoiceRead>
}): Promise<{
  ok: boolean
  reason?: string
  invoiceId?: string
  read?: InvoiceRead
  unclear?: boolean
}> {
  const loaded = await loadLiveLink(input.token, 'upload')
  if (!loaded.ok || !loaded.request || !loaded.link) return { ok: false, reason: loaded.reason || 'ended' }
  const invalid = fileLooksValid(input.bytes, input.contentType)
  if (invalid) return { ok: false, reason: invalid }

  const text = await readBytes(input.bytes, input.contentType)
  if (refuseSystemWrittenInvoice({ text, invoiceNumber: input.edited?.invoiceNumber })) {
    return { ok: false, reason: 'system_invoice' }
  }
  const parsed = parseInvoiceText(text)
  const read: InvoiceRead = { ...parsed, ...input.edited, unclear: parsed.unclear && !input.sendAnyway }
  if (parsed.unclear && !input.sendAnyway && !input.edited) {
    return { ok: true, unclear: true, read: parsed }
  }

  const request = loaded.request
  const invoiceId = db().collection(DEPOSIT_INVOICES).doc().id
  const page = 'p1'
  const path = depositInvoiceStoragePath(request.userId, request.id, invoiceId, page, input.fileName)
  const file = admin.storage().bucket().file(path)
  await file.save(input.bytes, { contentType: input.contentType, resumable: false })
  const [metadata] = await file.getMetadata()

  const seenSnap = await db()
    .collection(DEPOSIT_INVOICES)
    .where('invoiceNumber', '==', read.invoiceNumber || '')
    .limit(3)
    .get()
  const usedBefore = duplicateInvoiceNumber(
    read.invoiceNumber,
    seenSnap.docs.map((doc) => String(doc.data().invoiceNumber || ''))
  )
  const supplierKey = String(read.supplierName || '').trim().toLowerCase()
  let newSupplier = Boolean(supplierKey)
  if (supplierKey) {
    const prior = await db()
      .collection(DEPOSIT_INVOICES)
      .where('userId', '==', request.userId)
      .limit(40)
      .get()
    newSupplier = !prior.docs.some(
      (doc) => String(doc.data().read?.supplierName || '').trim().toLowerCase() === supplierKey
    )
  }

  await db()
    .collection(DEPOSIT_INVOICES)
    .doc(invoiceId)
    .set({
      userId: request.userId,
      requestId: request.id,
      creditKey: request.creditKey,
      paymentReference: request.paymentReference,
      generatedBySystem: false,
      onFile: 'unknown',
      checkedByPerson: false,
      documentPath: path,
      documentName: input.fileName,
      documentMd5: String(metadata.md5Hash || ''),
      documentGeneration: String(metadata.generation || ''),
      contentType: input.contentType,
      read,
      invoiceNumber: read.invoiceNumber,
      sendAnyway: Boolean(input.sendAnyway),
      flags: {
        unclearTotal: Boolean(parsed.unclear),
        wrongCurrency: Boolean(parsed.currency && parsed.currency !== 'ZAR'),
        invoiceNumberUsedBefore: usedBefore,
        newSupplier,
      },
      createdAtMs: Date.now(),
    })

  const invoiceIds = [...(Array.isArray(request.invoiceIds) ? request.invoiceIds : []), invoiceId]
  await db().collection(INVOICE_REQUESTS).doc(request.id).set(
    {
      invoiceIds,
      status: 'received',
      invoiceArrivedAtMs: Date.now(),
    },
    { merge: true }
  )
  return { ok: true, invoiceId, read, unclear: false }
}

export async function requestStateForUser(userId: string) {
  if (!(await isInvoiceSmsUser(userId))) return { enabled: false as const }
  const snap = await db()
    .collection(INVOICE_REQUESTS)
    .where('userId', '==', userId)
    .limit(8)
    .get()
  const requests = snap.docs
    .map((doc) => ({ id: doc.id, ...doc.data() }))
    .sort((a, b) => Number((b as { createdAtMs?: number }).createdAtMs || 0) - Number((a as { createdAtMs?: number }).createdAtMs || 0))
  const latest = requests[0] as Record<string, unknown> | undefined
  if (!latest) return { enabled: true as const, request: null }
  const invoiceIds = Array.isArray(latest.invoiceIds) ? latest.invoiceIds : []
  const invoices = []
  const reads = []
  for (const id of invoiceIds) {
    const inv = await db().collection(DEPOSIT_INVOICES).doc(String(id)).get()
    if (!inv.exists) continue
    const data = inv.data() || {}
    invoices.push({
      id: inv.id,
      supplierName: data.read?.supplierName || null,
      totalZar: data.read?.totalZar || null,
    })
    if (data.read) reads.push(data.read)
  }
  return {
    enabled: true as const,
    request: {
      id: latest.id,
      amountMzn: latest.amountMzn,
      amountZar: latest.amountZar,
      paymentReference: latest.paymentReference,
      createdAtMs: latest.createdAtMs,
      status: latest.status,
      invoices,
      reads,
      token: latest.token,
    },
  }
}

export { invoiceLinkUrl }
