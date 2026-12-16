/**
 * Proof-of-payment PDF template, shared by the app (client download) and the public
 * proof link (server). It only draws; every asset arrives through `ProofIo`, so the
 * same layout runs in the browser and in Node. No DOM, no Firebase, no globals.
 */
import { jsPDF } from 'jspdf'
import { formatDeskMajorZar } from '@/lib/desk/deskMoneyFormat'
import { payoutProofBankTileSrc, type PayoutProofFields } from '@/lib/notifications/payoutProofModel'

export type ProofIo = {
  /** Image / file at an app path (e.g. "/assets/icons/flag-za.png") as a data URL, or null. */
  loadDataUrl: (path: string) => Promise<string | null>
  /** File at an app path as base64 (fonts), or null. */
  loadBase64: (path: string) => Promise<string | null>
  /** QR code PNG data URL for a URL. */
  qr: (url: string) => Promise<string>
}

const PAGE_W = 210
const PAGE_H = 297
const MARGIN = 16
const FONT = 'DMSans'
/** WinAnsi-safe middot used in bank ··last4 lines. */
const DOT = '\u00B7'

async function installFonts(doc: jsPDF, io: ProofIo): Promise<boolean> {
  const [regular, bold] = await Promise.all([
    io.loadBase64('/fonts/DMSans-Regular.ttf'),
    io.loadBase64('/fonts/DMSans-Bold.ttf'),
  ])
  if (!regular || !bold) return false
  doc.addFileToVFS('DMSans-Regular.ttf', regular)
  doc.addFont('DMSans-Regular.ttf', FONT, 'normal')
  doc.addFileToVFS('DMSans-Bold.ttf', bold)
  doc.addFont('DMSans-Bold.ttf', FONT, 'bold')
  return true
}

async function loadBankTile(io: ProofIo, slug: string): Promise<string | null> {
  const primary = payoutProofBankTileSrc(slug)
  const img = await io.loadDataUrl(primary)
  if (img) return img
  return (
    (await io.loadDataUrl(`/assets/banks/bank-${slug}.png`)) ||
    (await io.loadDataUrl('/assets/banks/bank-generic-512.png')) ||
    (await io.loadDataUrl('/assets/banks/bank-generic.png'))
  )
}

function setFont(doc: jsPDF, weight: 'normal' | 'bold', size: number) {
  doc.setFont(FONT, weight)
  doc.setFontSize(size)
}

function drawPanel(doc: jsPDF, x: number, y: number, w: number, h: number) {
  doc.setFillColor(246, 245, 241)
  doc.roundedRect(x, y, w, h, 4, 4, 'F')
}

/** Small right-pointing arrow (avoids Unicode → which Helvetica/latin subsets mangle). */
function drawArrow(doc: jsPDF, x: number, y: number, color: [number, number, number]) {
  doc.setDrawColor(...color)
  doc.setFillColor(...color)
  doc.setLineWidth(0.45)
  doc.line(x, y, x + 3.2, y)
  doc.triangle(x + 3.2, y, x + 2.1, y - 0.9, x + 2.1, y + 0.9, 'F')
}

function drawKeyValue(doc: jsPDF, y: number, label: string, value: string): number {
  const left = MARGIN
  const right = PAGE_W - MARGIN
  setFont(doc, 'normal', 10)
  doc.setTextColor(94, 94, 102)
  doc.text(label, left, y)
  setFont(doc, 'bold', 10)
  doc.setTextColor(24, 24, 27)
  doc.text(value, right, y, { align: 'right' })
  doc.setDrawColor(226, 222, 211)
  doc.setLineWidth(0.2)
  doc.line(left, y + 3.4, right, y + 3.4)
  return y + 8.5
}

type InlineChunk =
  | { kind: 'text'; text: string; weight?: 'normal' | 'bold'; color?: [number, number, number] }
  | { kind: 'image'; dataUrl: string; size: number }
  | { kind: 'gap'; mm: number }

/** Draw a single line of mixed text + images with proper spacing (no overlap). */
function drawInlineRow(
  doc: jsPDF,
  x: number,
  y: number,
  chunks: InlineChunk[],
  opts?: { maxWidth?: number }
): number {
  const maxWidth = opts?.maxWidth ?? PAGE_W - MARGIN - x
  let cursor = x
  const startX = x
  let lineY = y
  const lineH = 5

  const advance = (w: number) => {
    if (cursor + w > startX + maxWidth && cursor > startX) {
      cursor = startX
      lineY += lineH
    }
    cursor += w
  }

  for (const chunk of chunks) {
    if (chunk.kind === 'gap') {
      advance(chunk.mm)
      continue
    }
    if (chunk.kind === 'image') {
      const size = chunk.size
      if (cursor + size > startX + maxWidth && cursor > startX) {
        cursor = startX
        lineY += lineH
      }
      doc.addImage(chunk.dataUrl, 'PNG', cursor, lineY - size * 0.72, size, size)
      cursor += size + 1.2
      continue
    }
    setFont(doc, chunk.weight || 'normal', 11)
    if (chunk.color) doc.setTextColor(...chunk.color)
    else doc.setTextColor(24, 24, 27)
    const words = chunk.text.split(/(\s+)/)
    for (const word of words) {
      if (!word) continue
      const w = doc.getTextWidth(word)
      if (cursor + w > startX + maxWidth && cursor > startX && !/^\s+$/.test(word)) {
        cursor = startX
        lineY += lineH
      }
      doc.text(word, cursor, lineY)
      cursor += w
    }
  }
  return lineY + 2
}

function bankLast4(fields: PayoutProofFields): string {
  return `${fields.payoutBankName} ${DOT}${DOT}${fields.payoutAccountLast4}`
}

/** Draw one A4 proof page for `fields` on the current page of `doc`. */
async function drawProofPage(doc: jsPDF, fields: PayoutProofFields, io: ProofIo): Promise<void> {
  const [lamp, flagMz, flagZa, payinBank, payoutBank, qrDataUrl] = await Promise.all([
    io.loadDataUrl('/assets/icons/paga-proof-lamp.png'),
    io.loadDataUrl('/assets/icons/flag-mz.png'),
    io.loadDataUrl('/assets/icons/flag-za.png'),
    loadBankTile(io, fields.payinBankSlug),
    loadBankTile(io, fields.payoutBankSlug),
    io.qr(fields.verifyUrl),
  ])

  /*
   * Static hero band — absolute slots so skipped optional details below never
   * collapse into header / Paid / amount. jsPDF baselines sit under glyphs, so
   * the amount needs explicit clearance under the Paid pill for its ascent.
   */
  const HERO = {
    headerTop: MARGIN,
    /** Extra air under the title/corridor line before the Paid pill. */
    headerH: 34,
    pillTop: MARGIN + 34,
    pillH: 7.5,
    /** Baseline for 32pt amount — keep ≥11mm below pill bottom. */
    amountBaseline: MARGIN + 34 + 7.5 + 12,
    amountBandBottom: MARGIN + 34 + 7.5 + 12 + 4,
    sentenceTop: MARGIN + 34 + 7.5 + 12 + 8,
  } as const

  // —— Header (fixed) ——
  {
    const y = HERO.headerTop
    const lampSize = 18
    if (lamp) doc.addImage(lamp, 'PNG', MARGIN, y, lampSize, lampSize)
    const titleLeft = MARGIN + lampSize + 3
    setFont(doc, 'bold', 18)
    doc.setTextColor(24, 24, 27)
    doc.text('Proof of payment', titleLeft, y + 7)

    setFont(doc, 'normal', 9.5)
    doc.setTextColor(94, 94, 102)
    const subY = y + 12.5
    const pagaBit = `PAGA ${DOT} Mozambique `
    doc.text(pagaBit, titleLeft, subY)
    const arrowX = titleLeft + doc.getTextWidth(pagaBit) + 0.6
    drawArrow(doc, arrowX, subY - 1.1, [94, 94, 102])
    doc.text(' South Africa', arrowX + 4.2, subY)

    setFont(doc, 'normal', 9.5)
    doc.setTextColor(94, 94, 102)
    const docLabel = 'Document '
    setFont(doc, 'bold', 9.5)
    const docNoW = doc.getTextWidth(fields.documentNo)
    setFont(doc, 'normal', 9.5)
    const docLabelW = doc.getTextWidth(docLabel)
    doc.text(docLabel, PAGE_W - MARGIN - docNoW - docLabelW, y + 3.2)
    setFont(doc, 'bold', 9.5)
    doc.setTextColor(24, 24, 27)
    doc.text(fields.documentNo, PAGE_W - MARGIN, y + 3.2, { align: 'right' })
    setFont(doc, 'normal', 9.5)
    doc.setTextColor(94, 94, 102)
    doc.text(`Issued ${fields.issuedAtLabel}`, PAGE_W - MARGIN, y + 7.5, {
      align: 'right',
    })
  }

  // —— Paid pill (fixed — always present on a proof) ——
  {
    const y = HERO.pillTop
    setFont(doc, 'bold', 9.5)
    const pillLabel = fields.statusLabel || 'Paid'
    const pillW = Math.max(22, doc.getTextWidth(pillLabel) + 14)
    doc.setFillColor(221, 243, 232)
    doc.roundedRect(MARGIN, y, pillW, HERO.pillH, 3.6, 3.6, 'F')
    doc.setDrawColor(47, 122, 85)
    doc.setLineWidth(0.55)
    doc.line(MARGIN + 3.2, y + 3.8, MARGIN + 4.6, y + 5.2)
    doc.line(MARGIN + 4.6, y + 5.2, MARGIN + 7.2, y + 2.7)
    doc.setTextColor(47, 122, 85)
    doc.text(pillLabel, MARGIN + 9.5, y + 5.1)
  }

  // —— Hero amount (fixed band under pill) ——
  {
    setFont(doc, 'bold', 32)
    doc.setTextColor(24, 24, 27)
    doc.text(fields.payoutAmountLabel, MARGIN, HERO.amountBaseline)
  }

  // —— Hero sentence (starts at reserved slot; may wrap downward) ——
  let y = drawInlineRow(
    doc,
    MARGIN,
    HERO.sentenceTop,
    [
      { kind: 'text', text: 'paid to ', weight: 'normal' },
      { kind: 'text', text: fields.beneficiaryName, weight: 'bold' },
      { kind: 'text', text: ' at ', weight: 'normal' },
      ...(payoutBank
        ? ([{ kind: 'image', dataUrl: payoutBank, size: 4.5 }] as InlineChunk[])
        : []),
      { kind: 'text', text: bankLast4(fields), weight: 'bold' },
      { kind: 'text', text: ' in ', weight: 'normal' },
      ...(flagZa ? ([{ kind: 'image', dataUrl: flagZa, size: 3.6 }] as InlineChunk[]) : []),
      { kind: 'text', text: ' South Africa', weight: 'normal' },
      {
        kind: 'text',
        text: ` on ${fields.paidAtLabel}.`,
        weight: 'normal',
        color: [94, 94, 102],
      },
    ],
    { maxWidth: PAGE_W - MARGIN * 2 }
  )
  // Body may skip optional rows, but never climb above the hero floor.
  y = Math.max(y + 8, HERO.sentenceTop + 14)

  // —— From / To panels ——
  const gap = 4
  const panelW = (PAGE_W - MARGIN * 2 - gap) / 2
  const panelH = 40
  drawPanel(doc, MARGIN, y, panelW, panelH)
  drawPanel(doc, MARGIN + panelW + gap, y, panelW, panelH)

  const drawCorridorPanel = (
    px: number,
    title: string,
    flag: string | null,
    amount: string,
    name: string,
    bankLine: string,
    bankImg: string | null,
    whenLine: string
  ) => {
    let cy = y + 6
    if (flag) doc.addImage(flag, 'PNG', px + 5, cy - 2.8, 3.6, 3.6)
    setFont(doc, 'bold', 8)
    doc.setTextColor(94, 94, 102)
    doc.text(title, px + (flag ? 10 : 5), cy)
    cy += 8
    setFont(doc, 'bold', 15)
    doc.setTextColor(24, 24, 27)
    doc.text(amount, px + 5, cy)
    cy += 6.5
    setFont(doc, 'bold', 9.5)
    doc.text(name, px + 5, cy)
    cy += 5.5
    setFont(doc, 'normal', 9)
    doc.setTextColor(94, 94, 102)
    doc.text('into ', px + 5, cy)
    let bx = px + 5 + doc.getTextWidth('into ')
    if (bankImg) {
      doc.addImage(bankImg, 'PNG', bx, cy - 3.2, 4, 4)
      bx += 5.2
    }
    doc.text(bankLine, bx, cy)
    cy += 5
    doc.text(whenLine, px + 5, cy)
  }

  drawCorridorPanel(
    MARGIN,
    'FROM MOZAMBIQUE',
    flagMz,
    fields.payinAmountLabel,
    fields.payerName,
    fields.payinBankName,
    payinBank,
    `Received ${fields.receivedAtLabel}`
  )
  drawCorridorPanel(
    MARGIN + panelW + gap,
    'TO SOUTH AFRICA',
    flagZa,
    fields.payoutAmountLabel,
    fields.beneficiaryName,
    bankLast4(fields),
    payoutBank,
    `Paid ${fields.paidAtLabel}`
  )
  y += panelH + 10

  // —— Route ——
  setFont(doc, 'bold', 8)
  doc.setTextColor(94, 94, 102)
  doc.text('ROUTE', MARGIN, y)
  let rx = MARGIN + 14
  const routeY = y - 3.2
  const routeBanks: Array<{ img: string | null; label: string }> = [
    { img: payinBank, label: fields.payinBankName },
    { img: payoutBank, label: fields.payoutBankName },
  ]
  for (let i = 0; i < routeBanks.length; i++) {
    const b = routeBanks[i]!
    if (b.img) {
      doc.addImage(b.img, 'PNG', rx, routeY, 5, 5)
      rx += 6.2
    }
    setFont(doc, 'bold', 9.5)
    doc.setTextColor(24, 24, 27)
    doc.text(b.label, rx, y)
    rx += doc.getTextWidth(b.label) + 3
    if (i < routeBanks.length - 1) {
      drawArrow(doc, rx, y - 1.1, [138, 138, 146])
      rx += 5.5
    }
  }
  if (fields.settlementTimeLabel) {
    setFont(doc, 'normal', 9.5)
    doc.setTextColor(94, 94, 102)
    const settled = `Settled in `
    const boldBit = fields.settlementTimeLabel
    setFont(doc, 'bold', 9.5)
    const boldW = doc.getTextWidth(boldBit)
    setFont(doc, 'normal', 9.5)
    const settledW = doc.getTextWidth(settled)
    const start = PAGE_W - MARGIN - settledW - boldW
    doc.text(settled, start, y)
    setFont(doc, 'bold', 9.5)
    doc.setTextColor(24, 24, 27)
    doc.text(boldBit, start + settledW, y)
  }
  y += 10

  // —— Details ——
  setFont(doc, 'bold', 8)
  doc.setTextColor(94, 94, 102)
  doc.text('DETAILS', MARGIN, y)
  y += 7
  if (fields.paymentReference) {
    y = drawKeyValue(doc, y, 'Payment reference', fields.paymentReference)
  }
  if (fields.payinId) {
    y = drawKeyValue(
      doc,
      y,
      'Pay-in ID',
      `# ${fields.payinId} ${DOT} part ${fields.partNo} of ${fields.partTotal}`
    )
  }
  if (fields.fxRateLabel) {
    y = drawKeyValue(doc, y, 'Exchange rate', fields.fxRateLabel)
  }
  y = drawKeyValue(doc, y, 'Fees', fields.feesLine.replace(/\u2014/g, '-'))
  y = drawKeyValue(doc, y, 'Payout method', fields.payoutMethod)
  if (fields.bankConfirmationRef) {
    y = drawKeyValue(
      doc,
      y,
      `Bank confirmation (${fields.payoutBankName})`,
      fields.bankConfirmationRef
    )
  }
  y += 4

  if (fields.parts && fields.parts.length > 1) {
    setFont(doc, 'bold', 8)
    doc.setTextColor(94, 94, 102)
    doc.text(`ALL PARTS OF PAY-IN # ${fields.payinId || fields.documentNo}`, MARGIN, y)
    y += 7
    for (const part of fields.parts) {
      y = drawKeyValue(
        doc,
        y,
        `Part ${part.no} ${DOT} ${part.paidAtLabel}`,
        part.amountLabel
      )
    }
    const totalZar = fields.parts.reduce((sum, p) => sum + p.amountZar, 0)
    y = drawKeyValue(doc, y, 'Total', formatDeskMajorZar(totalZar))
    y += 2
  }

  // —— Verify ——
  const verifyH = 22
  const verifyY = Math.min(Math.max(y + 6, PAGE_H - 52), PAGE_H - 52)
  drawPanel(doc, MARGIN, verifyY, PAGE_W - MARGIN * 2, verifyH)
  if (qrDataUrl) doc.addImage(qrDataUrl, 'PNG', MARGIN + 3.5, verifyY + 3, 16, 16)
  setFont(doc, 'bold', 10.5)
  doc.setTextColor(24, 24, 27)
  doc.text('Verify this document', MARGIN + 24, verifyY + 8)
  setFont(doc, 'normal', 9)
  doc.setTextColor(94, 94, 102)
  const verifyLines = doc.splitTextToSize(
    `Scan the code or visit ${fields.verifyUrlDisplay}. The details shown there must match this page.`,
    PAGE_W - MARGIN * 2 - 28
  )
  doc.text(verifyLines, MARGIN + 24, verifyY + 13)

  // —— Footer ——
  setFont(doc, 'normal', 8)
  doc.setTextColor(138, 138, 146)
  doc.text(fields.issuerLegalLine.replace(/\u00B7/g, DOT), MARGIN, PAGE_H - 14)
  const foot = doc.splitTextToSize(
    `This document confirms that PAGA paid the amount above to the account shown. The receiving bank's own records are final. Questions: ${fields.supportContact}.`,
    PAGE_W - MARGIN * 2
  )
  doc.text(foot, MARGIN, PAGE_H - 10)

}

/**
 * One A4 proof-of-payment page per entry (a combined PDF is simply several pages).
 */
export async function renderPayoutProofPdf(pages: PayoutProofFields[], io: ProofIo): Promise<jsPDF> {
  // Cache assets: the same icons and bank tiles repeat on every page.
  const cache = new Map<string, Promise<string | null>>()
  const cached: ProofIo = {
    loadDataUrl: (p) => {
      if (!cache.has(`d:${p}`)) cache.set(`d:${p}`, io.loadDataUrl(p))
      return cache.get(`d:${p}`)!
    },
    loadBase64: io.loadBase64,
    qr: io.qr,
  }
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true })
  const fontsOk = await installFonts(doc, cached)
  if (!fontsOk) {
    // Fallback still works, but layout assumes DM Sans metrics.
    console.warn('[PoP] DM Sans failed to load; using Helvetica')
    doc.setFont('helvetica', 'normal')
  }
  for (let i = 0; i < pages.length; i++) {
    if (i > 0) doc.addPage()
    await drawProofPage(doc, pages[i]!, cached)
  }
  return doc
}
