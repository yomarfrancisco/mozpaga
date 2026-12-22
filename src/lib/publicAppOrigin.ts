/** Canonical public origin for MozPaga / PAGA. */
export const PUBLIC_APP_ORIGIN = 'https://www.mozpaga.xyz'

function stripTrailingSlash(value: string): string {
  return value.trim().replace(/\/$/, '')
}

function isLegacyPublicHost(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase()
    return host === 'gobankless.app' || host === 'www.gobankless.app'
  } catch {
    return /gobankless\.app/i.test(value)
  }
}

export function getPublicAppOrigin(): string {
  const fromEnv = stripTrailingSlash(process.env.NEXT_PUBLIC_APP_URL || '')
  if (fromEnv && !isLegacyPublicHost(fromEnv)) return fromEnv
  return PUBLIC_APP_ORIGIN
}

/** Use a configured callback URL unless it still points at a legacy gobankless host. */
export function resolvePublicAppUrl(configured: string | undefined, path: string): string {
  const fallback = `${getPublicAppOrigin()}${path.startsWith('/') ? path : `/${path}`}`
  const value = (configured || '').trim()
  if (!value || isLegacyPublicHost(value)) return fallback
  return value
}
