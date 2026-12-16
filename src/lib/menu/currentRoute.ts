/**
 * The user's current route (corridor) as the menu shows it: "Mozambique to South Africa"
 * with both flags. Today every account has this one route, so it is a constant; when
 * routes become per-user, this is the one place to read them from.
 */
export type MenuRouteCountry = { name: string; flag: string }

export type MenuRoute = { from: MenuRouteCountry; to: MenuRouteCountry }

export const CURRENT_ROUTE: MenuRoute = {
  from: { name: 'Mozambique', flag: '/assets/icons/flag-mz-menu.png' },
  to: { name: 'South Africa', flag: '/assets/icons/flag-za-menu.png' },
}

/** "Mozambique to South Africa". */
export function routeHeadline(route: MenuRoute = CURRENT_ROUTE): string {
  return `${route.from.name} to ${route.to.name}`
}
