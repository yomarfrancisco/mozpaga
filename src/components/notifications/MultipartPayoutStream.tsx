'use client'

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Check, ChevronLeft, ChevronRight, Download, RotateCcw } from 'lucide-react'
import { useDesktopLayout } from '@/lib/desk/useDesktopLayout'
import type { ActivityItem } from '@/store/activity'
import { DESK_TEAM } from '@/lib/desk/threadModel'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { holdDeskReadingAfterHeightChange, readingPostBelowStreamTop } from '@/lib/desk/deskScrollClear'
import { USER_PLACEHOLDER_AVATAR } from '@/lib/avatarAssets'
import { downloadPayoutProofPdf } from '@/lib/notifications/payoutProofPdf'
import { useUserProfileStore } from '@/store/userProfile'
import {
  buildMultipartStreamCards,
  siblingPaidPartsForPayIn,
  type MultipartStreamCard,
  type MultipartStreamRow,
} from '@/lib/notifications/multipartPayoutStream'
import {
  findJourneyForPayout,
  journeyRoleFor,
  journeyWithHostPaid,
} from '@/lib/payoutJourney/journeyTypes'
import { resolvePartPaidZar } from '@/lib/notifications/singlePaymentPayout'
import { buildJourneyStreamCards } from '@/lib/payoutJourney/journeyStream'
import { payInBankSrc } from '@/lib/payoutJourney/routeBanks'
import { routeTiles } from '@/lib/payoutJourney/routeTiles'
import { useNowTick, usePayoutJourneys } from '@/lib/payoutJourney/journeyStore'
import styles from './MultipartPayoutStream.module.css'

/** A tapped row folds back after this long (also on another tap or a scroll). */
const OPEN_ROW_MS = 3000
/** Wait for the sideways swipe to stop before the row takes the new card's height. */
const SWIPE_SETTLE_MS = 90

function naturalCardHeight(card: HTMLElement): number {
  return Math.ceil(Math.max(card.scrollHeight, card.getBoundingClientRect().height))
}

/** Closing proofs exchange on the all-paid card (board 87.22). */
const PROOFS_SEEN_KEY = 'paga.multipartProofsSeen'
const YES_AFTER_ASK_MS = 900
const DOWNLOAD_AFTER_YES_MS = 700

function readProofsSeenMap(): Record<string, true> {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(PROOFS_SEEN_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as Record<string, true>
  } catch {
    return {}
  }
}

function hasSeenProofsExchange(cardId: string): boolean {
  const id = String(cardId || '').trim()
  if (!id) return false
  return readProofsSeenMap()[id] === true
}

function markProofsExchangeSeen(cardId: string): void {
  const id = String(cardId || '').trim()
  if (!id || typeof window === 'undefined') return
  try {
    const map = readProofsSeenMap()
    if (map[id]) return
    map[id] = true
    window.localStorage.setItem(PROOFS_SEEN_KEY, JSON.stringify(map))
  } catch {
    // ignore quota / private mode
  }
}

// Boards 95.19 / 95.20. The scroller bleeds to the screen edges (the stream sits in a
// 16pt-margin column). One card: full column width. Two or more: screen width minus the
// side margins (40), 10 apart, the current one 16 from the right edge, the previous
// one peeking ~14 on the left. The CSS gives the cards the same width this maths assumes.
const CARD_MARGIN = 40
const GAP = 10
const EDGE = 16

function streamMetrics() {
  const desktop =
    typeof window !== 'undefined' && window.matchMedia('(min-width: 1200px)').matches
  return desktop
    ? { margin: 36, gap: 12, edge: 0 }
    : { margin: CARD_MARGIN, gap: GAP, edge: EDGE }
}

function cardWidthFor(screenW: number): number {
  return Math.max(0, screenW - streamMetrics().margin)
}

/** scrollLeft that puts card `i` 16 from the right edge. */
function scrollLeftFor(i: number, count: number, screenW: number): number {
  const { gap, edge } = streamMetrics()
  const w = cardWidthFor(screenW)
  const target = edge + i * (w + gap) + w - (screenW - edge)
  const max = Math.max(0, edge * 2 + count * w + (count - 1) * gap - screenW)
  return Math.max(0, Math.min(max, target))
}

/** Which card is sitting at the right edge for this scrollLeft. */
function indexAtScroll(scrollLeft: number, count: number, screenW: number): number {
  const { gap, edge } = streamMetrics()
  const w = cardWidthFor(screenW)
  const i = Math.round((scrollLeft + screenW - 2 * edge - w) / (w + gap))
  return Math.max(0, Math.min(count - 1, i))
}

function StatusIcon({ status }: { status: MultipartStreamRow['status'] }) {
  if (status === 'paid') {
    return (
      <span className={[styles.statusIcon, styles.statusPaid].join(' ')} aria-hidden>
        <Check size={12} strokeWidth={3.6} color="#fff" />
      </span>
    )
  }
  if (status === 'active') {
    return <span className={[styles.statusIcon, styles.statusActive].join(' ')} aria-hidden />
  }
  if (status === 'moved') {
    return (
      <span className={[styles.statusIcon, styles.statusMoved].join(' ')} aria-hidden>
        <RotateCcw size={11} strokeWidth={2.6} />
      </span>
    )
  }
  return <span className={[styles.statusIcon, styles.statusPending].join(' ')} aria-hidden />
}

/**
 * The tiles of a tappable row. Every tile of both states is always rendered; the ones
 * not in the current state collapse to nothing, so opening slides the path out from
 * behind the two closed tiles (and closing tucks it back).
 */
function RouteTiles({
  banks,
  destSrc,
  open,
  faint,
}: {
  banks: string[]
  destSrc: string
  open: boolean
  faint: boolean
}) {
  const tiles = routeTiles({ payInSrc: payInBankSrc(null), banks, destSrc })
  const visible = tiles.filter((t) => (open ? t.open : t.closed))
  const dense = open && visible.length >= 5
  let seen = 0
  return (
    <>
      {tiles.map((t, ti) => {
        const shown = open ? t.open : t.closed
        const order = shown ? seen++ : 0
        const cls = [
          styles.logo,
          styles.logoTile,
          dense ? styles.logoDense : '',
          t.kind === 'more' ? styles.logoMore : '',
          faint ? styles.logoFaint : '',
          shown ? '' : styles.logoHidden,
        ]
          .filter(Boolean)
          .join(' ')
        const style = {
          zIndex: 20 - ti,
          marginLeft: !shown || order === 0 ? 0 : open ? (dense ? -1 : 1) : -5,
          transitionDelay: open && shown ? `${40 + order * 45}ms` : '0ms',
        }
        return t.kind === 'more' ? (
          <span key={t.key} className={cls} style={style} aria-hidden>
            +{t.n}
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={t.key} className={cls} style={style} src={t.src} alt="" draggable={false} />
        )
      })}
    </>
  )
}

/** Rows with no route detail to open (older payments, folded days): the two folded tiles as before. */
function LegacyTiles({ row }: { row: MultipartStreamRow }) {
  const faint = row.routeFaint === true
  const plus = row.routePlus && row.routePlus > 0 ? Math.min(9, row.routePlus) : 0
  const offset = plus ? 1 : 0
  return (
    <>
      {plus ? (
        <span
          className={[styles.logo, styles.logoMore, faint ? styles.logoFaint : ''].filter(Boolean).join(' ')}
          style={{ zIndex: 9 }}
          aria-hidden
        >
          +{plus}
        </span>
      ) : null}
      {row.bankLogos.map((src, li) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`${src}-${li}`}
          className={[styles.logo, faint ? styles.logoFaint : ''].filter(Boolean).join(' ')}
          src={src}
          alt=""
          width={24}
          height={24}
          draggable={false}
          style={{ zIndex: 9 - (li + offset) * 2 }}
        />
      ))}
    </>
  )
}

/**
 * Tapping a part row opens its route (board 95.21): the two tiles unfold into the whole
 * path and the amount rolls up to its short form. The key names one row on the whole stream.
 */
function PartsList({
  card,
  openKey,
  onToggle,
}: {
  card: MultipartStreamCard
  openKey: string | null
  onToggle: (key: string) => void
}) {
  if (!card.groups.length) return null
  return (
    <div className={styles.partsBox}>
      {card.groups.map((group) => (
        <div key={group.label}>
          <p className={styles.groupLabel}>{group.label}</p>
          {group.rows.map((row, i) => {
            const rowKey = `${card.id}|${group.label}|${i}`
            // Part rows with a route open; folded day rows do not.
            const destSrc = row.bankLogos[row.bankLogos.length - 1]
            const banks = row.routeBanks || []
            const tappable = !row.foldParts && Boolean(destSrc) && banks.length > 0
            const open = tappable && openKey === rowKey
            const amountOpen = row.amountOpen && row.amountOpen !== row.amountLabel ? row.amountOpen : null
            // Parts still to come (planned or on their way, folded future days too) are
            // faded; paid parts and past days are at full strength. An open row is too.
            const faded = (row.status === 'pending' || row.status === 'active') && !open
            return (
            <div
              key={`${group.label}-${row.timeLabel}-${i}`}
              className={[styles.row, tappable ? styles.rowTap : '', open ? styles.rowOpen : '', faded ? styles.rowFaded : '']
                .filter(Boolean)
                .join(' ')}
              {...(tappable
                ? {
                    role: 'button',
                    tabIndex: 0,
                    'aria-expanded': open,
                    'aria-label': `${row.foldParts ? `${row.timeLabel}, ${row.foldParts}` : row.timeLabel}, ${row.amountFull || row.amountLabel}, route`,
                    onClick: () => onToggle(rowKey),
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        onToggle(rowKey)
                      }
                    },
                  }
                : {})}
            >
              <StatusIcon status={row.status} />
              <span
                className={[
                  styles.time,
                  row.status === 'moved' || row.struckTimeLabel ? styles.timeStruck : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {row.struckTimeLabel || row.timeLabel}
              </span>
              {row.foldParts ? <span className={styles.foldParts}>{row.foldParts}</span> : null}
              <span className={styles.logos}>
                {tappable ? (
                  <RouteTiles
                    banks={banks}
                    destSrc={destSrc!}
                    open={open}
                    faint={row.routeFaint === true}
                  />
                ) : (
                  <LegacyTiles row={row} />
                )}
              </span>
              {tappable && amountOpen ? (
                <span className={styles.amountBox}>
                  <span className={[styles.amountClosed, open ? styles.amountOut : ''].filter(Boolean).join(' ')}>
                    {row.amountLabel}
                  </span>
                  <span
                    className={[styles.amountOpened, open ? styles.amountIn : ''].filter(Boolean).join(' ')}
                    aria-hidden
                  >
                    {amountOpen}
                  </span>
                </span>
              ) : (
                <span className={styles.amount}>{row.amountLabel}</span>
              )}
            </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

function AllPaidProofs({
  card,
  part1,
  deskFeed,
}: {
  card: MultipartStreamCard
  part1: ActivityItem
  deskFeed: ActivityItem[]
}) {
  const [showYes, setShowYes] = useState(false)
  const [showDownload, setShowDownload] = useState(false)
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLDivElement | null>(null)
  const startedRef = useRef(false)
  const finishedRef = useRef(false)
  const avatar = DESK_TEAM.sam.avatar
  const userAvatar = useUserProfileStore((s) => s.profile.avatarUrl) || USER_PLACEHOLDER_AVATAR
  const n = card.proofsTotal || 0

  const revealAll = useCallback(() => {
    setShowYes(true)
    setShowDownload(true)
    markProofsExchangeSeen(card.id)
  }, [card.id])

  // Already seen, including a swipe back after the stream remounts: show the finished exchange.
  useLayoutEffect(() => {
    if (!hasSeenProofsExchange(card.id)) return
    startedRef.current = true
    finishedRef.current = true
    revealAll()
  }, [card.id, revealAll])

  // First time the card is on screen: ask, then the user's reply, then Download.
  useEffect(() => {
    if (startedRef.current || hasSeenProofsExchange(card.id)) return
    const el = rootRef.current
    const cardEl = el?.closest('article') || el
    if (!cardEl) return
    let yesTimer = 0
    let downloadTimer = 0
    const play = () => {
      if (startedRef.current) return
      startedRef.current = true
      if (prefersReducedMotion()) {
        finishedRef.current = true
        revealAll()
        return
      }
      yesTimer = window.setTimeout(() => {
        setShowYes(true)
        downloadTimer = window.setTimeout(() => {
          setShowDownload(true)
          markProofsExchangeSeen(card.id)
          finishedRef.current = true
        }, DOWNLOAD_AFTER_YES_MS)
      }, YES_AFTER_ASK_MS)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.25)) play()
      },
      { threshold: [0.25] }
    )
    observer.observe(cardEl)
    return () => {
      observer.disconnect()
      window.clearTimeout(yesTimer)
      window.clearTimeout(downloadTimer)
      // Strict Mode remounts the effect. If the exchange has not finished, let it play again.
      if (!finishedRef.current && !hasSeenProofsExchange(card.id)) {
        startedRef.current = false
        setShowYes(false)
        setShowDownload(false)
      }
    }
  }, [card.id, revealAll])

  const onDownload = async () => {
    if (busy) return
    setBusy(true)
    try {
      const siblings = siblingPaidPartsForPayIn(part1, deskFeed)
      for (const row of siblings) {
        await downloadPayoutProofPdf(row, deskFeed)
      }
    } catch (error) {
      console.error('[MultipartPayoutStream] proofs download failed:', error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div ref={rootRef} className={styles.proofs}>
      <div className={styles.askRow}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.askAvatar} src={avatar} alt="" width={46} height={46} />
        <div className={styles.askBubble}>Want all {n} proofs?</div>
      </div>
      {showYes ? (
        <div className={styles.yesRow}>
          <div className={styles.yesBubble}>Yes please</div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.yesAvatar} src={userAvatar} alt="" width={46} height={46} />
        </div>
      ) : null}
      {showDownload ? (
        <div className={styles.downloadRow}>
          <button
            type="button"
            className={styles.downloadBtn}
            onClick={() => void onDownload()}
            disabled={busy}
          >
            <Download size={17} strokeWidth={2.8} aria-hidden />
            {busy ? 'Preparing…' : 'Download'}
          </button>
        </div>
      ) : null}
    </div>
  )
}

function StreamCardView({
  card,
  single,
  clipToRow,
  part1,
  deskFeed,
  openKey,
  onToggle,
}: {
  card: MultipartStreamCard
  single: boolean
  clipToRow: boolean
  part1: ActivityItem
  deskFeed: ActivityItem[]
  openKey: string | null
  onToggle: (key: string) => void
}) {
  const tone =
    card.kind === 'plan'
      ? styles.cardPlan
      : card.kind === 'progress'
        ? styles.cardProgress
        : card.kind === 'reroute'
          ? styles.cardReroute
          : styles.cardAllPaid
  return (
    <article
      className={[
        styles.card,
        tone,
        single ? styles.cardSingle : '',
        clipToRow ? styles.cardClip : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-stream-card={card.kind}
      aria-label={card.title}
    >
      <div className={styles.copyBlock}>
        <h3 className={styles.title}>{card.title}</h3>
        <p className={styles.subtitle}>{card.subtitle}</p>
      </div>
      {card.timerValue ? (
        <div className={styles.timerBlock}>
          <p className={styles.timerLabel}>{card.timerLabel}</p>
          <p className={styles.timerValue}>{card.timerValue}</p>
          <div className={styles.barTrack} aria-hidden>
            <div className={styles.barFill} style={{ width: `${card.progressPct}%` }} />
          </div>
        </div>
      ) : null}
      {card.kind === 'all_paid' ? (
        <AllPaidProofs card={card} part1={part1} deskFeed={deskFeed} />
      ) : (
        <PartsList card={card} openKey={openKey} onToggle={onToggle} />
      )}
    </article>
  )
}

/**
 * Growing horizontal card stream under the part-1 paid video tile (87.16–87.22).
 */
export function MultipartPayoutStream({
  part1,
  deskFeed,
}: {
  part1: ActivityItem
  deskFeed: ActivityItem[]
}) {
  // Live clock: countdowns and progress move without waiting for a new event.
  const nowMs = useNowTick(15_000)
  const journeys = usePayoutJourneys()
  const cards = useMemo(() => {
    // Until the journey record has reported, show nothing rather than a guess.
    if (!journeys.ready) return []
    // The tick is quantised (it can be up to 15 s behind), so never read time from it
    // alone: a payment made a moment ago must not look like it is in the future.
    const now = Math.max(nowMs || 0, Date.now())
    const anchorMs =
      typeof part1.payoutPaidAtMs === 'number' && part1.payoutPaidAtMs > 0
        ? part1.payoutPaidAtMs
        : typeof part1.createdAt === 'number'
          ? part1.createdAt
          : undefined
    // A journey post names its journey; a paid-out post is matched by its own payout
    // event, then by payment reference.
    const journey = part1.journeyId
      ? journeys.journeys.find((j) => j.journeyId === part1.journeyId) || null
      : journeyRoleFor(journeys.journeys, part1)?.journey ??
        findJourneyForPayout(journeys.journeys, {
          id: part1.id,
          paymentReference: part1.paymentReference,
          paidAtMs: anchorMs,
        })
    // The stream is the journey record, nothing else. The paid post IS the immediate
    // payment, so the list shows it paid at its real time even if the record lags.
    if (journey?.mode === 'live') {
      const asRecorded =
        part1.routingAction === 'payout_confirmed' && anchorMs != null
          ? journeyWithHostPaid(journey, {
              id: part1.id,
              paidAtMs: anchorMs,
              amountZar: resolvePartPaidZar(part1),
            })
          : journey
      return buildJourneyStreamCards(asRecorded, now)
    }
    // Just accepted, record not here yet: show no card until it can show the right state.
    if (!journey && (part1.journeyId || (anchorMs != null && now - anchorMs < 2 * 60_000))) {
      return []
    }
    // Pay-ins that were already in progress on the earlier flow: only real payouts.
    return buildMultipartStreamCards(part1, deskFeed, now)
  }, [part1, deskFeed, nowMs, journeys])
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  // One row is open (its route unfolded) at a time, across every card in the stream.
  const [openKey, setOpenKey] = useState<string | null>(null)
  const onToggleRow = useCallback((key: string) => setOpenKey((cur) => (cur === key ? null : key)), [])
  const [active, setActive] = useState(() => Math.max(0, cards.length - 1))
  const [rowHeight, setRowHeight] = useState<number | null>(null)
  const [swipeSettled, setSwipeSettled] = useState(true)
  const userBrowsingRef = useRef(false)
  const lastCountRef = useRef(cards.length)
  const swipeSettledRef = useRef(true)
  const settleTimerRef = useRef(0)
  const activeRef = useRef(active)
  const reduced = prefersReducedMotion()
  const single = cards.length <= 1
  const desktop = useDesktopLayout()
  activeRef.current = active
  swipeSettledRef.current = swipeSettled

  const scrollToIndex = useCallback(
    (index: number, smooth: boolean) => {
      const el = scrollerRef.current
      if (!el || single) return
      const max = Math.max(0, cards.length - 1)
      const i = Math.max(0, Math.min(max, index))
      // Newest sits 16 from the right edge; the previous one peeks on the left.
      const left = scrollLeftFor(i, cards.length, el.clientWidth)
      el.scrollTo({ left, behavior: smooth && !reduced ? 'smooth' : 'auto' })
      setActive(i)
    },
    [cards.length, reduced, single]
  )

  // Open / remount: sit on the latest card.
  useEffect(() => {
    if (!cards.length) return
    const latest = cards.length - 1
    userBrowsingRef.current = false
    requestAnimationFrame(() => scrollToIndex(latest, false))
    lastCountRef.current = cards.length
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [part1.id, journeys.ready])

  // New card while on latest → slide to it; if user swiped back, only add the dot.
  useEffect(() => {
    if (cards.length <= lastCountRef.current) {
      lastCountRef.current = cards.length
      return
    }
    const wasOnLatest = active >= lastCountRef.current - 1
    lastCountRef.current = cards.length
    if (wasOnLatest && !userBrowsingRef.current) {
      scrollToIndex(cards.length - 1, true)
      // The first card is still narrowing (350ms) while this slides: settle once it is done.
      const settle = window.setTimeout(() => scrollToIndex(cards.length - 1, false), 420)
      return () => window.clearTimeout(settle)
    }
  }, [active, cards.length, scrollToIndex])

  const sizeRowToCard = useCallback(
    (index: number, animate: boolean) => {
      const el = scrollerRef.current
      if (!el) return
      const card = el.querySelectorAll<HTMLElement>('[data-stream-card]')[index]
      if (!card) return
      const next = naturalCardHeight(card)
      if (next <= 0) return
      if (!animate || reduced) el.style.transition = 'none'
      setRowHeight(next)
      el.style.height = `${next}px`
      el.style.setProperty('--stream-row-h', `${next}px`)
      if (!animate || reduced) {
        requestAnimationFrame(() => {
          el.style.transition = ''
        })
      }
    },
    [reduced]
  )

  const markSwipeMoving = useCallback(() => {
    swipeSettledRef.current = false
    setSwipeSettled(false)
    if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current)
    settleTimerRef.current = window.setTimeout(() => {
      swipeSettledRef.current = true
      setSwipeSettled(true)
      sizeRowToCard(activeRef.current, true)
    }, SWIPE_SETTLE_MS)
  }, [sizeRowToCard])

  useLayoutEffect(() => {
    if (!cards.length) return
    sizeRowToCard(activeRef.current, false)
  }, [cards.length, part1.id, journeys.ready, sizeRowToCard])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el || !cards.length) return
    const observer = new ResizeObserver(() => {
      if (!swipeSettledRef.current) return
      sizeRowToCard(activeRef.current, true)
    })
    el.querySelectorAll<HTMLElement>('[data-stream-card]').forEach((card) => observer.observe(card))
    return () => observer.disconnect()
  }, [cards, sizeRowToCard])

  useEffect(() => {
    const el = scrollerRef.current
    const stream = el?.closest('[data-multipart-stream]')
    const feed = stream?.closest('[data-desk-feed]')
    if (!(stream instanceof HTMLElement) || !(feed instanceof HTMLElement)) return
    let lastH = stream.getBoundingClientRect().height
    let belowTop = readingPostBelowStreamTop(feed, stream)
    const observer = new ResizeObserver(() => {
      const nextH = stream.getBoundingClientRect().height
      if (Math.abs(nextH - lastH) < 0.5) return
      lastH = nextH
      belowTop = holdDeskReadingAfterHeightChange(feed, stream, belowTop)
    })
    observer.observe(stream)
    return () => observer.disconnect()
  }, [cards.length, part1.id])

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current)
    }
  }, [])

  useEffect(() => {
    const el = scrollerRef.current
    if (!el || single) return
    let ticking = false
    const onScroll = () => {
      markSwipeMoving()
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const next = indexAtScroll(el.scrollLeft, cards.length, el.clientWidth)
        setActive(next)
        userBrowsingRef.current = next < cards.length - 1
      })
    }
    const onScrollEnd = () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current)
      swipeSettledRef.current = true
      setSwipeSettled(true)
      const next = indexAtScroll(el.scrollLeft, cards.length, el.clientWidth)
      setActive(next)
      sizeRowToCard(next, true)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('scrollend', onScrollEnd)
    return () => {
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('scrollend', onScrollEnd)
    }
  }, [cards.length, markSwipeMoving, single, sizeRowToCard])

  // The open row folds back after ~3 s, on another tap, or when the desk or the stream
  // is actually scrolled. Opening the route can nudge the pinned feed by a pixel; that
  // must not count, or the banks fold away before they are seen.
  useEffect(() => {
    if (!openKey) return
    const close = () => setOpenKey(null)
    const timer = window.setTimeout(close, OPEN_ROW_MS)
    const streamEl = scrollerRef.current
    const feed = streamEl?.closest('[data-desk-feed]')
    const feedEl = feed instanceof HTMLElement ? feed : null
    const feedTop = feedEl?.scrollTop ?? 0
    const streamLeft = streamEl?.scrollLeft ?? 0
    const onScroll = (event: Event) => {
      const target = event.target
      if (streamEl && target === streamEl) {
        if (Math.abs(streamEl.scrollLeft - streamLeft) > 8) close()
        return
      }
      if (feedEl && Math.abs(feedEl.scrollTop - feedTop) > 8) {
        close()
        return
      }
      if (streamEl && Math.abs(streamEl.scrollLeft - streamLeft) > 8) close()
    }
    streamEl?.addEventListener('scroll', onScroll, { passive: true })
    // Scroll events do not bubble: capture catches the feed scrolling around the stream too.
    window.addEventListener('scroll', onScroll, { passive: true, capture: true })
    return () => {
      window.clearTimeout(timer)
      streamEl?.removeEventListener('scroll', onScroll)
      window.removeEventListener('scroll', onScroll, { capture: true })
    }
  }, [openKey])

  const stepCard = (delta: number) => {
    const next = Math.max(0, Math.min(cards.length - 1, active + delta))
    userBrowsingRef.current = next < cards.length - 1
    scrollToIndex(next, !reduced)
  }

  useEffect(() => {
    if (!desktop || cards.length <= 1) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return
      }
      event.preventDefault()
      stepCard(event.key === 'ArrowRight' ? 1 : -1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // stepCard closes over the current index; rebind when that index changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktop, active, cards.length])

  if (!cards.length) return null

  return (
    <div className={styles.stream} data-multipart-stream>
      <div
        ref={scrollerRef}
        className={[
          styles.scroller,
          single ? styles.scrollerSingle : '',
          rowHeight != null ? styles.scrollerSized : '',
        ]
          .filter(Boolean)
          .join(' ')}
        style={
          rowHeight != null
            ? ({ height: rowHeight, ['--stream-row-h']: `${rowHeight}px` } as CSSProperties)
            : undefined
        }
      >
        {cards.map((card, i) => (
          <StreamCardView
            key={card.id}
            card={card}
            single={single}
            clipToRow={!single && (!swipeSettled || i !== active)}
            part1={part1}
            deskFeed={deskFeed}
            openKey={openKey}
            onToggle={onToggleRow}
          />
        ))}
      </div>
      {!single ? (
        desktop ? (
          <div className={styles.pinNav}>
            <button
              type="button"
              className={styles.pinArrow}
              aria-label="Previous payment card"
              disabled={active <= 0}
              onClick={() => stepCard(-1)}
            >
              <ChevronLeft size={18} strokeWidth={2.2} aria-hidden />
            </button>
            <div className={styles.pinDots}>
              {cards.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  className={[styles.dot, i === active ? styles.dotActive : ''].filter(Boolean).join(' ')}
                  aria-label={`Payment card ${i + 1} of ${cards.length}`}
                  aria-current={i === active ? 'true' : undefined}
                  onClick={() => {
                    setActive(i)
                    userBrowsingRef.current = i < cards.length - 1
                    scrollToIndex(i, !reduced)
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              className={styles.pinArrow}
              aria-label="Next payment card"
              disabled={active >= cards.length - 1}
              onClick={() => stepCard(1)}
            >
              <ChevronRight size={18} strokeWidth={2.2} aria-hidden />
            </button>
          </div>
        ) : (
          <div className={styles.dots} aria-hidden>
            {cards.map((card, i) => (
              <span
                key={card.id}
                className={[styles.dot, i === active ? styles.dotActive : ''].filter(Boolean).join(' ')}
              />
            ))}
          </div>
        )
      ) : null}
    </div>
  )
}
