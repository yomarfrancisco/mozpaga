'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Download, RotateCcw } from 'lucide-react'
import type { ActivityItem } from '@/store/activity'
import { DESK_TEAM } from '@/lib/desk/threadModel'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { downloadPayoutProofPdf } from '@/lib/notifications/payoutProofPdf'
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

// Boards 95.19 / 95.20. The scroller bleeds to the screen edges (the stream sits in a
// 16pt-margin column). One card: full column width. Two or more: each ~350 on a 390 phone
// (scales with the screen), 10 apart, the current one 16 from the right edge, the previous
// one peeking ~14 on the left. The CSS gives the cards the same width this maths assumes.
const CARD_RATIO = 350 / 390
const GAP = 10
const EDGE = 16

function cardWidthFor(screenW: number): number {
  return screenW * CARD_RATIO
}

/** scrollLeft that puts card `i` 16 from the right edge. */
function scrollLeftFor(i: number, count: number, screenW: number): number {
  const w = cardWidthFor(screenW)
  const target = EDGE + i * (w + GAP) + w - (screenW - EDGE)
  const max = Math.max(0, EDGE * 2 + count * w + (count - 1) * GAP - screenW)
  return Math.max(0, Math.min(max, target))
}

/** Which card is sitting at the right edge for this scrollLeft. */
function indexAtScroll(scrollLeft: number, count: number, screenW: number): number {
  const w = cardWidthFor(screenW)
  const i = Math.round((scrollLeft + screenW - 2 * EDGE - w) / (w + GAP))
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
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const avatar = DESK_TEAM.sam.avatar
  const n = card.proofsTotal || 0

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
    <div className={styles.proofs}>
      <div className={styles.askRow}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.askAvatar} src={avatar} alt="" width={28} height={28} />
        <div className={styles.askBubble}>Want all {n} proofs?</div>
      </div>
      {accepted ? (
        <>
          <div className={styles.yesRow}>
            <div className={styles.yesBubble}>Yes please</div>
          </div>
          <div className={styles.downloadRow}>
            <button
              type="button"
              className={styles.downloadBtn}
              onClick={() => void onDownload()}
              disabled={busy}
            >
              <Download size={17} strokeWidth={2.6} aria-hidden />
              {busy ? 'Preparing…' : 'Download'}
            </button>
          </div>
        </>
      ) : (
        <div className={styles.yesRow}>
          <button type="button" className={styles.yesBtn} onClick={() => setAccepted(true)}>
            Yes please
          </button>
        </div>
      )}
    </div>
  )
}

function StreamCardView({
  card,
  single,
  part1,
  deskFeed,
  openKey,
  onToggle,
}: {
  card: MultipartStreamCard
  single: boolean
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
      className={[styles.card, tone, single ? styles.cardSingle : ''].filter(Boolean).join(' ')}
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
        <>
          {/* Multi-day pay-ins list one ticked row per day above the proofs. */}
          <PartsList card={card} openKey={openKey} onToggle={onToggle} />
          <AllPaidProofs card={card} part1={part1} deskFeed={deskFeed} />
        </>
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
  const userBrowsingRef = useRef(false)
  const lastCountRef = useRef(cards.length)
  const reduced = prefersReducedMotion()
  const single = cards.length <= 1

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

  useEffect(() => {
    const el = scrollerRef.current
    if (!el || single) return
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        const next = indexAtScroll(el.scrollLeft, cards.length, el.clientWidth)
        setActive(next)
        userBrowsingRef.current = next < cards.length - 1
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [cards.length, single])

  // The open row folds back after ~3 s, on another tap, or when anything scrolls.
  useEffect(() => {
    if (!openKey) return
    const close = () => setOpenKey(null)
    const timer = window.setTimeout(close, OPEN_ROW_MS)
    const el = scrollerRef.current
    el?.addEventListener('scroll', close, { passive: true })
    // Scroll events do not bubble: capture catches the feed scrolling around the stream too.
    window.addEventListener('scroll', close, { passive: true, capture: true })
    return () => {
      window.clearTimeout(timer)
      el?.removeEventListener('scroll', close)
      window.removeEventListener('scroll', close, { capture: true })
    }
  }, [openKey])

  if (!cards.length) return null

  return (
    <div className={styles.stream} data-multipart-stream>
      <div
        ref={scrollerRef}
        className={[styles.scroller, single ? styles.scrollerSingle : ''].filter(Boolean).join(' ')}
      >
        {cards.map((card) => (
          <StreamCardView
            key={card.id}
            card={card}
            single={single}
            part1={part1}
            deskFeed={deskFeed}
            openKey={openKey}
            onToggle={onToggleRow}
          />
        ))}
      </div>
      {!single ? (
        <div className={styles.dots} aria-hidden>
          {cards.map((card, i) => (
            <span
              key={card.id}
              className={[styles.dot, i === active ? styles.dotActive : ''].filter(Boolean).join(' ')}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}
