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

const NEAR_BOTTOM_PX = 120

/**
 * After a card above grows or shrinks, keep the post the client is reading still.
 * Near the bottom the feed stays pinned, and the newest post still rests below close.
 */
export function holdDeskReadingAfterHeightChange(
  feed: HTMLElement,
  stream: HTMLElement,
  belowTopBefore: number | null
): number | null {
  const distanceFromBottom = feed.scrollHeight - feed.scrollTop - feed.clientHeight
  if (distanceFromBottom <= NEAR_BOTTOM_PX) {
    feed.scrollTop = feed.scrollHeight
    keepLatestDeskMessageBelowClose(feed)
    return null
  }
  if (belowTopBefore == null) return readingPostBelowStreamTop(feed, stream)
  const belowTopAfter = readingPostBelowStreamTop(feed, stream)
  if (belowTopAfter == null) return null
  const drift = belowTopAfter - belowTopBefore
  if (Math.abs(drift) > 0.5) feed.scrollTop += drift
  return readingPostBelowStreamTop(feed, stream)
}

/** Top of the first post below this stream that the client can still be reading. */
export function readingPostBelowStreamTop(feed: HTMLElement, stream: HTMLElement): number | null {
  const host = stream.closest('[data-desk-item-at]')
  if (!(host instanceof HTMLElement)) return null
  const posts = Array.from(
    feed.querySelectorAll<HTMLElement>('[data-desk-item-at], [data-desk-offline]')
  )
  const idx = posts.indexOf(host)
  const below = idx >= 0 ? posts[idx + 1] : null
  if (!below) return null
  const feedRect = feed.getBoundingClientRect()
  const belowTop = below.getBoundingClientRect().top
  if (belowTop >= feedRect.bottom) return null
  if (host.getBoundingClientRect().bottom > belowTop + 1) return null
  return belowTop
}
