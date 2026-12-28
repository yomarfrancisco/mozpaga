/**
 * Production API usage measurement.
 * Stores anonymised aggregates only. Never stores raw keys, signatures or bodies.
 * This records traffic. It does not reject requests.
 */

import { createHash } from 'node:crypto'

async function adminDb() {
  const { getAdminDb } = await import('@/lib/firebaseAdmin')
  return getAdminDb()
}

export type ApiUsageSurface = 'desk' | 'mcp' | 'vault' | 'pair' | 'sandbox'

export type ApiUsageEvent = {
  surface: ApiUsageSurface
  endpoint: string
  status: number
  latencyMs: number
  authorization?: string | null
  bodyApiKey?: string | null
  mcpMethod?: string | null
  failed?: boolean
}

const memory = {
  inFlight: 0,
  peakInFlight: 0,
}

export function hashCredential(raw: string | null | undefined): string | null {
  const value = String(raw || '').trim()
  if (!value) return null
  return createHash('sha256').update(value).digest('hex').slice(0, 16)
}

export function credentialFromRequest(authorization?: string | null, bodyApiKey?: string | null): string | null {
  const header = String(authorization || '')
  const bearer = header.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
  return hashCredential(bearer || bodyApiKey || null)
}

function hourId(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 13).replace(/[-:T]/g, '')
}

function minuteId(nowMs: number): string {
  return new Date(nowMs).toISOString().slice(0, 16).replace(/[-:T]/g, '')
}

function safeEndpoint(endpoint: string): string {
  return endpoint.replace(/[^\w./:-]+/g, '_').slice(0, 80) || 'unknown'
}

export function currentApiConcurrency(): { inFlight: number; peakInFlight: number } {
  return { inFlight: memory.inFlight, peakInFlight: memory.peakInFlight }
}

export async function recordApiUsage(event: ApiUsageEvent, nowMs = Date.now()): Promise<void> {
  memory.inFlight += 1
  memory.peakInFlight = Math.max(memory.peakInFlight, memory.inFlight)
  const endpoint = safeEndpoint(event.endpoint)
  const credential = credentialFromRequest(event.authorization, event.bodyApiKey)
  const hour = hourId(nowMs)
  const minute = minuteId(nowMs)
  const latencyMs = Math.max(0, Math.round(event.latencyMs))
  const error = event.failed === true || event.status >= 500
  try {
    console.info(
      JSON.stringify({
        type: 'paga.api.usage',
        surface: event.surface,
        endpoint,
        status: event.status,
        latencyMs,
        credential,
        mcpMethod: event.mcpMethod || null,
        failed: error,
        inFlight: memory.inFlight,
        atMs: nowMs,
      }),
    )
    if (process.env.VERCEL_ENV !== 'production' || event.surface === 'sandbox') {
      return
    }
    const db = await adminDb()
    const hourRef = db.collection('apiUsageHourly').doc(`${event.surface}_${hour}`)
    const credRef = credential
      ? db.collection('apiUsageCredentialHourly').doc(`${event.surface}_${hour}_${credential}`)
      : null
    const batch = db.batch()
    batch.set(
      hourRef,
      {
        surface: event.surface,
        hour,
        requests: increment(1),
        errors: increment(error ? 1 : 0),
        latencyMsSum: increment(latencyMs),
        [`endpoints.${endpoint}.requests`]: increment(1),
        [`endpoints.${endpoint}.errors`]: increment(error ? 1 : 0),
        [`endpoints.${endpoint}.latencyMsSum`]: increment(latencyMs),
        [`statuses.${event.status}`]: increment(1),
        peakInFlight: memory.peakInFlight,
        updatedAtMs: nowMs,
      },
      { merge: true },
    )
    if (credRef) {
      batch.set(
        credRef,
        {
          surface: event.surface,
          hour,
          credential,
          requests: increment(1),
          errors: increment(error ? 1 : 0),
          [`endpoints.${endpoint}`]: increment(1),
          [`minutes.${minute}`]: increment(1),
          updatedAtMs: nowMs,
        },
        { merge: true },
      )
    }
    await batch.commit()
  } catch (error) {
    console.warn('[apiUsage] record failed', error instanceof Error ? error.message : 'unknown')
  } finally {
    memory.inFlight = Math.max(0, memory.inFlight - 1)
  }
}

/** Record usage without delaying the API response. Persistence remains best-effort. */
export function recordApiUsageSoon(event: ApiUsageEvent): void {
  void recordApiUsage(event)
}

function increment(n: number) {
  // Loaded lazily so unit tests can import hash helpers without Firebase Admin.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const admin = require('firebase-admin') as typeof import('firebase-admin')
  return admin.firestore.FieldValue.increment(n)
}
