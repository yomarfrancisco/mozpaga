export function isDocsPathname(pathname: string | null | undefined): boolean {
  if (!pathname) return false
  return pathname === '/docs' || pathname.startsWith('/docs/')
}

export function isDocsHostName(host: string | null | undefined): boolean {
  const name = String(host || '')
    .split(':')[0]
    .toLowerCase()
  return name === 'docs.mozpaga.xyz' || name === 'docs.localhost'
}

export function isDocsSurface(pathname: string | null | undefined, host?: string | null): boolean {
  return isDocsPathname(pathname) || isDocsHostName(host)
}
