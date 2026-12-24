/**
 * How far below the feed top a message should rest when it scrolls into place.
 * The start of the message sits 16px below the close button.
 */
export function deskScrollClearPx(feed: HTMLElement): number {
  const padT = parseFloat(getComputedStyle(feed).paddingTop) || 0
  const close = document.querySelector<HTMLElement>('button[class*="deskAskClose"]')
  if (!close) return Math.max(padT, 80)
  const feedTop = feed.getBoundingClientRect().top
  const closeBottom = close.getBoundingClientRect().bottom
  return Math.max(padT, Math.ceil(closeBottom - feedTop + 16))
}

function deskMessageStartEl(message: HTMLElement): HTMLElement {
  return message.querySelector<HTMLElement>('[class*="speakerPill"]') || message
}

/**
 * If a message start would rest beside or under close, move it to the 16px gap.
 * Returns true when the feed had to move.
 */
export function keepDeskMessageStartBelowClose(feed: HTMLElement, message: HTMLElement): boolean {
  const start = deskMessageStartEl(message)
  const clear = deskScrollClearPx(feed)
  const feedTop = feed.getBoundingClientRect().top
  const startTop = start.getBoundingClientRect().top
  const minTop = feedTop + clear
  if (startTop >= minTop - 0.5) return false
  feed.scrollTop += startTop - minTop
  return true
}

/** Same rest rule for the newest desk post after an open or a new message. */
export function keepLatestDeskMessageBelowClose(feed: HTMLElement): boolean {
  const nodes = feed.querySelectorAll<HTMLElement>('[data-desk-item-at], [data-desk-offline]')
  const last = nodes[nodes.length - 1]
  if (!last) return false
  return keepDeskMessageStartBelowClose(feed, last)
}
