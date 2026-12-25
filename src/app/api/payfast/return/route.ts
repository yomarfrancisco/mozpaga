/**
 * PayFast Return Handler
 *
 * PayFast redirects the payer here after checkout. This route never credits a
 * wallet. Crediting happens only after a signed ITN marks the payment COMPLETE,
 * then the signed-in owner calls /api/payfast/credit.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/firebase-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const ref = searchParams.get('ref')

    if (!ref || ref.trim() === '') {
      return NextResponse.redirect(new URL('/?error=missing_ref', request.url))
    }

    const db = getDb()
    const paymentDoc = await db.collection('payments').doc(ref).get()
    if (!paymentDoc.exists) {
      return NextResponse.redirect(new URL('/?error=payment_not_found', request.url))
    }

    const status = String(paymentDoc.data()?.status || 'PENDING')
    if (status === 'PENDING') {
      return NextResponse.redirect(new URL(`/?ref=${ref}&status=pending`, request.url))
    }

    return NextResponse.redirect(new URL(`/?ref=${ref}`, request.url))
  } catch (error: unknown) {
    console.error('[PayFast Return] Error:', error)
    return NextResponse.redirect(new URL('/?error=return_processing_failed', request.url))
  }
}
