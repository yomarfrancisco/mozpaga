/**
 * Route (corridor) countries for the profile menu.
 *
 * ONE list per side, in rollout order: the first entry is live today, the rest are upcoming and
 * sit behind it in the stack, nearest first. To roll a country out, flip its `live` to true (and
 * make sure a rate exists for the pair); to add one, add a line. Nothing else needs to change.
 */
export type RouteCountry = {
  code: string
  /** Full name, shown on the front card and in the menu's Route tile. */
  name: string
  /** Short name for the strip behind the front card (defaults to `name`). */
  short?: string
  flag: string
  /** Live countries can be picked; the rest show "Coming soon". */
  live: boolean
}

export type MenuRouteCountry = { name: string; flag: string }

export type MenuRoute = { from: MenuRouteCountry; to: MenuRouteCountry }

export const FROM_COUNTRIES: RouteCountry[] = [
  { code: 'MZ', name: 'Mozambique', flag: '/assets/icons/flag-mz-menu.png', live: true },
  { code: 'ZW', name: 'Zimbabwe', flag: '/assets/icons/flag-zw-menu.png', live: false },
  { code: 'MW', name: 'Malawi', flag: '/assets/icons/flag-mw-menu.png', live: false },
]

export const TO_COUNTRIES: RouteCountry[] = [
  { code: 'ZA', name: 'South Africa', flag: '/assets/icons/flag-za-menu.png', live: true },
  { code: 'NA', name: 'Namibia', flag: '/assets/icons/flag-na-menu.png', live: false },
  { code: 'US', name: 'United States', short: 'USA', flag: '/assets/icons/flag-us-menu.png', live: false },
  { code: 'GB', name: 'United Kingdom', short: 'UK', flag: '/assets/icons/flag-gb-menu.png', live: false },
]

export const DEFAULT_FROM = 'MZ'
export const DEFAULT_TO = 'ZA'

/** Pairs that have a live rate today. */
export function routeHasRate(from: string, to: string): boolean {
  return from === 'MZ' && to === 'ZA'
}

export function menuRoute(fromCode: string, toCode: string): MenuRoute {
  const from = FROM_COUNTRIES.find((c) => c.code === fromCode) ?? FROM_COUNTRIES[0]
  const to = TO_COUNTRIES.find((c) => c.code === toCode) ?? TO_COUNTRIES[0]
  return { from, to }
}

/** "Mozambique to South Africa". */
export function routeHeadline(route: MenuRoute): string {
  return `${route.from.name} to ${route.to.name}`
}
