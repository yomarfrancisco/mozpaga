/**
 * Production API lifecycle.
 * A surface is deprecated only when it is listed here with an announcement date.
 * Sunset headers are sent only when a sunset date is published.
 */

export const DEPRECATION_NOTICE_DAYS = 90
export const DEPRECATION_POLICY_URL = 'https://docs.mozpaga.xyz/errors-and-ops#deprecation-and-sunset'

export type DeprecationException = 'security' | 'regulatory' | 'fraud' | 'financial_integrity'

export type RegisteredDeprecation = {
  id: string
  surfaces: string[]
  announcedOn: string
  sunsetOn: string | null
  replacement: string | null
  migrationUrl: string
  exception: DeprecationException | null
}

/** No production interface currently has a published sunset date. */
export const REGISTERED_DEPRECATIONS: RegisteredDeprecation[] = []

export function findDeprecation(surface: string): RegisteredDeprecation | null {
  return REGISTERED_DEPRECATIONS.find((item) => item.surfaces.includes(surface)) || null
}

function httpDate(isoDay: string): string | null {
  const ms = Date.parse(`${isoDay}T00:00:00.000Z`)
  if (!Number.isFinite(ms)) return null
  return new Date(ms).toUTCString()
}

export function deprecationHeaders(surface: string): Record<string, string> {
  const item = findDeprecation(surface)
  if (!item) return {}
  const headers: Record<string, string> = {
    Deprecation: 'true',
    Link: `<${item.migrationUrl}>; rel="deprecation"; type="text/html"`,
  }
  const announcedMs = Date.parse(`${item.announcedOn}T00:00:00.000Z`)
  if (Number.isFinite(announcedMs)) headers.Deprecation = `@${Math.floor(announcedMs / 1000)}`
  if (item.sunsetOn) {
    const sunset = httpDate(item.sunsetOn)
    if (sunset) headers.Sunset = sunset
  }
  return headers
}
