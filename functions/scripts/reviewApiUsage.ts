/**
 * Review anonymised production API usage aggregates.
 * Does not print raw credentials. Does not recommend a numeric limit from a thin sample.
 *
 *   pnpm exec tsx functions/scripts/reviewApiUsage.ts
 */

import * as admin from 'firebase-admin'

const MIN_DAYS_FOR_THRESHOLD_REVIEW = 30

function db() {
  if (!admin.apps.length) admin.initializeApp()
  return admin.firestore()
}

function hourToDay(hour: string): string {
  return `${hour.slice(0, 4)}-${hour.slice(4, 6)}-${hour.slice(6, 8)}`
}

async function main() {
  const hours = await db().collection('apiUsageHourly').get()
  const creds = await db().collection('apiUsageCredentialHourly').get()
  const days = new Set<string>()
  let requests = 0
  let errors = 0
  let latencyMsSum = 0
  const bySurface: Record<string, number> = {}
  const byEndpoint: Record<string, number> = {}

  for (const doc of hours.docs) {
    const data = doc.data() || {}
    const hour = String(data.hour || '')
    if (hour.length >= 8) days.add(hourToDay(hour))
    const surface = String(data.surface || 'unknown')
    if (surface === 'sandbox') continue
    const count = Number(data.requests) || 0
    requests += count
    errors += Number(data.errors) || 0
    latencyMsSum += Number(data.latencyMsSum) || 0
    bySurface[surface] = (bySurface[surface] || 0) + count
    const endpoints = (data.endpoints || {}) as Record<string, { requests?: number }>
    for (const [name, row] of Object.entries(endpoints)) {
      byEndpoint[`${surface}:${name}`] = (byEndpoint[`${surface}:${name}`] || 0) + (Number(row?.requests) || 0)
    }
  }

  let peakCredentialMinute = 0
  const polling: Record<string, number> = {}
  for (const doc of creds.docs) {
    const data = doc.data() || {}
    if (String(data.surface || '') === 'sandbox') continue
    const minutes = (data.minutes || {}) as Record<string, number>
    for (const count of Object.values(minutes)) {
      peakCredentialMinute = Math.max(peakCredentialMinute, Number(count) || 0)
    }
    const endpoints = (data.endpoints || {}) as Record<string, number>
    for (const name of ['get_payments', 'get_events', 'get_rates', 'get_calendar']) {
      polling[name] = (polling[name] || 0) + (Number(endpoints[name]) || 0)
    }
  }

  const dayCount = days.size
  const adequate = dayCount >= MIN_DAYS_FOR_THRESHOLD_REVIEW && requests > 0
  const report = {
    daysObserved: dayCount,
    firstDay: [...days].sort()[0] || null,
    lastDay: [...days].sort().at(-1) || null,
    requests,
    errors,
    errorRate: requests ? errors / requests : null,
    meanLatencyMs: requests ? latencyMsSum / requests : null,
    bySurface,
    byEndpoint,
    credentialHours: creds.size,
    peakCredentialRequestsPerMinute: peakCredentialMinute,
    polling,
    thresholdReviewReady: adequate,
    note: adequate
      ? 'The sample covers at least 30 distinct days. Review peaks, error rates and polling before proposing a numeric limit. Do not publish a limit from this report alone.'
      : 'The sample is not yet adequate for a numeric production limit. Keep the current no-numeric-limit behaviour.',
  }
  console.log(JSON.stringify(report, null, 2))
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
