/**
 * Public proof-of-payment link (the one in the payout SMS). No login: the token is
 * the credential (256 random bits, never expires), and ops can revoke it.
 *
 *  /p/<token> → application/pdf, rendered from the snapshot frozen at confirm time
 *               with the same template as the in-app download.
 */
import { NextRequest, NextResponse } from 'next/server'
import QRCode from 'qrcode'
import { getAdminDb } from '@/lib/firebaseAdmin'
import {
  buildPayoutProofFieldsFromSnapshot,
  publicRecordFromFields,
  type ProofLinkSnapshot,
} from '@/lib/notifications/payoutProofModel'
import { renderPayoutProofPdf, type ProofIo } from '@/lib/notifications/payoutProofRender'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NO_STORE = {
  // Revocation has to take effect immediately, so nothing may cache the PDF.
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow',
} as const

function page(status: number, title: string, text: string) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:420px;margin:20vh auto;padding:0 20px;color:#18181b"><h1 style="font-size:20px">${title}</h1><p style="color:#52525b;line-height:1.5">${text}</p></body></html>`
  return new NextResponse(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', ...NO_STORE },
  })
}

function serverProofIo(origin: string): ProofIo {
  async function bytes(path: string): Promise<Buffer | null> {
    try {
      const res = await fetch(`${origin}${path}`, { cache: 'force-cache' })
      if (!res.ok) return null
      return Buffer.from(await res.arrayBuffer())
    } catch {
      return null
    }
  }
  return {
    loadDataUrl: async (path) => {
      const buf = await bytes(path)
      if (!buf) return null
      const mime = path.endsWith('.png') ? 'image/png' : path.endsWith('.svg') ? 'image/svg+xml' : 'image/jpeg'
      return `data:${mime};base64,${buf.toString('base64')}`
    },
    loadBase64: async (path) => (await bytes(path))?.toString('base64') ?? null,
    qr: (url) =>
      QRCode.toDataURL(url, {
        margin: 1,
        width: 256,
        errorCorrectionLevel: 'M',
        color: { dark: '#18181B', light: '#FFFFFF' },
      }),
  }
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> | { token: string } }) {
  const { token: rawToken } = await Promise.resolve(ctx.params)
  const token = String(rawToken || '')
  // Tokens are base64url, 43 chars. Anything else cannot exist; don't hit the database.
  if (!/^[A-Za-z0-9_-]{32,128}$/.test(token)) {
    return page(404, 'Link not found', 'This proof link is not valid.')
  }

  try {
    const db = getAdminDb()
    const snap = await db.collection('proofLinks').doc(token).get()
    if (!snap.exists) return page(404, 'Link not found', 'This proof link is not valid.')
    const link = snap.data() as {
      revoked?: boolean
      snapshot?: ProofLinkSnapshot
      userId?: string
      kind?: string
    }
    if (link.revoked === true) {
      return page(
        410,
        'This link has been withdrawn',
        'PAGA turned this proof link off. If you need the proof of payment, open the payment in the app or write to info@mozpaga.xyz.'
      )
    }
    const snapshot = link.snapshot
    if (!snapshot || !Array.isArray(snapshot.pages) || !snapshot.pages.length) {
      return page(404, 'Link not found', 'This proof link is not valid.')
    }

    const origin = 'https://www.mozpaga.xyz'
    const fields = buildPayoutProofFieldsFromSnapshot(snapshot, origin)
    if (!fields.length) return page(404, 'Link not found', 'This proof link is not valid.')

    // The QR on every page points at /v/<proofId>; make sure that record exists.
    await Promise.all(
      fields.map((f) =>
        db
          .collection('publicPayoutProofs')
          .doc(f.proofId)
          .set(
            { ...publicRecordFromFields(f, snapshot.issuedAtMs), userId: link.userId || null, updatedAtMs: Date.now() },
            { merge: true }
          )
      )
    ).catch((err) => console.warn('[p/token] verify record upsert failed', err))

    const assetOrigin = req.nextUrl.origin || origin
    const pdf = await renderPayoutProofPdf(fields, serverProofIo(assetOrigin))
    const body = Buffer.from(pdf.output('arraybuffer'))
    const name =
      fields.length > 1
        ? `paga-proof-${fields[0]!.documentNo.replace(/-\d+$/, '').toLowerCase()}-all-parts.pdf`
        : `paga-proof-${fields[0]!.documentNo.toLowerCase()}.pdf`

    // Count opens (best effort, never blocks the PDF).
    void db
      .collection('proofLinks')
      .doc(token)
      .set({ lastOpenedAtMs: Date.now() }, { merge: true })
      .catch(() => undefined)

    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${name}"`,
        'Content-Length': String(body.length),
        ...NO_STORE,
      },
    })
  } catch (error) {
    console.error('[p/token]', error)
    return page(500, 'Something went wrong', 'We could not open this proof right now. Please try again in a minute.')
  }
}
