/**
 * How far below the feed top a message should rest when it scrolls into place.
 * Phone feed padding is only the label inset, so close would cover a right-hand
 * button or the parts arrows if rest used that padding alone.
 */
export function deskScrollClearPx(feed: HTMLElement): number {
  const padT = parseFloat(getComputedStyle(feed).paddingTop) || 0
  if (typeof window !== 'undefined' && window.matchMedia('(min-width: 1200px)').matches) {
    return padT
  }
  const close = document.querySelector<HTMLElement>('button[class*="deskAskClose"]')
  if (!close) return Math.max(padT, 80)
  const feedTop = feed.getBoundingClientRect().top
  const closeBottom = close.getBoundingClientRect().bottom
  return Math.max(padT, Math.ceil(closeBottom - feedTop + 12))
}
