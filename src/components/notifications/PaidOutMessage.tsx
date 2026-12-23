'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Download } from 'lucide-react'
import type { ActivityItem } from '@/store/activity'
import { DESK_TEAM, deskAgentFor } from '@/lib/desk/threadModel'
import { prefersReducedMotion } from '@/lib/deskSnap'
import {
  useAllowDeskMotionVideo,
  useDeskMotionVideo,
} from '@/lib/desk/useDeskMotionVideo'
import { useConnectivityStore } from '@/store/connectivity'
import { deskTileMedia } from '@/lib/desk/deskTileMedia'
import { useDesktopLayout } from '@/lib/desk/useDesktopLayout'
import { downloadPayoutProofPdf } from '@/lib/notifications/payoutProofPdf'
import {
  hasSeenPayoutCelebration,
  markPayoutCelebrationFinished,
  startPayoutCelebration,
} from '@/lib/notifications/payoutCelebration'
import { markFirstPayoutRoutingDone } from '@/lib/notifications/firstPayoutRoutingGate'
import { getFirebaseAuth } from '@/lib/firebase'
import {
  isSinglePaymentPayout,
  resolvePartPaidZar,
  resolveSinglePaidFigures,
} from '@/lib/notifications/singlePaymentPayout'
import { clockHm, multipartCelebrationFigures } from '@/lib/notifications/multipartPayoutStream'
import {
  findJourneyForPayout,
  journeyRoleFor,
  journeyWithHostPaid,
} from '@/lib/payoutJourney/journeyTypes'
import { journeyPartOneMeta } from '@/lib/payoutJourney/journeyStream'
import { useNowTick, usePayoutJourneys } from '@/lib/payoutJourney/journeyStore'
import { DeskTypingDots } from '@/components/notifications/DeskTypingDots'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import { MultipartPayoutStream } from '@/components/notifications/MultipartPayoutStream'
import '@/lib/desk/deskVideoTile.css'
import styles from './PaidOutMessage.module.css'

const READY_SKIP_MS = 150
const PLACEHOLDER_MIN_MS = 600
const LIVE_ARRIVAL_PLACEHOLDER_MS = 800
const VIDEO_READY_FALLBACK_MS = 3000
const SKELETON_FADE_MS = 300

function scrollPillUnderHeader(root: HTMLElement, smooth: boolean) {
  const feed = root.closest('[data-desk-feed]') as HTMLElement | null
  if (!feed) return
  const padT = parseFloat(getComputedStyle(feed).paddingTop) || 0
  const feedTop = feed.getBoundingClientRect().top
  const rootTop = root.getBoundingClientRect().top
  const next = feed.scrollTop + (rootTop - feedTop) - padT
  feed.scrollTo({
    top: Math.max(0, next),
    behavior: smooth ? 'smooth' : 'auto',
  })
}

/**
 * Board 87.14 / 87.15 / 87.16 — paid video tile + Proof.
 * Multi-part part 1 also mounts the growing stream underneath (no second speaker pill).
 * Celebration once per part-1 / single payout when the user is watching (or next open).
 */
export function PaidOutMessage({
  item,
  onReady,
  liveArrival = false,
  deskFeed,
  multipart = false,
  journeyOwned = false,
}: {
  item: ActivityItem
  onReady?: () => void
  liveArrival?: boolean
  deskFeed?: ActivityItem[] | null
  /** Board 87.16 — part 1 of a multi-part order. */
  multipart?: boolean
  /** A live payout journey owns this post; `multipart` already says if it has more parts. */
  journeyOwned?: boolean
}) {
  const online = useConnectivityStore((s) => s.online)
  const desktop = useDesktopLayout()
  const tile = deskTileMedia('paid', desktop)
  const agentKey = deskAgentFor(item)
  const agent = DESK_TEAM[agentKey]
  const feed = deskFeed || []
  const multi = journeyOwned ? multipart : multipart || !isSinglePaymentPayout(item)
  // Part-1 copy comes from the payout journey record (real next time, or "planning"),
  // never from an estimated schedule. Held blank until we know which journey.
  // Pay-ins that were already in progress on the earlier flow show only what was paid.
  const journeys = usePayoutJourneys()
  const nowTick = useNowTick(30_000)
  const baseMultiFigs = multi ? multipartCelebrationFigures(item, feed) : null
  let multiFigs = baseMultiFigs
  if (baseMultiFigs) {
    if (!journeys.ready) {
      multiFigs = { ...baseMultiFigs, elapsedLabel: '', metaLine: '' }
    } else {
      const paidAt =
        typeof item.payoutPaidAtMs === 'number' && item.payoutPaidAtMs > 0
          ? item.payoutPaidAtMs
          : typeof item.createdAt === 'number'
            ? item.createdAt
            : nowTick
      const journey =
        journeyRoleFor(journeys.journeys, item)?.journey ??
        findJourneyForPayout(journeys.journeys, {
          id: item.id,
          paymentReference: item.paymentReference,
          paidAtMs: paidAt,
        })
      const fresh = (nowTick || paidAt) - paidAt < 2 * 60_000
      if (journey?.mode === 'live' || (!journey && fresh)) {
        // This post is the immediate payment, even if the record has not caught up yet.
        const asOfPost =
          journey?.mode === 'live'
            ? journeyWithHostPaid(journey, {
                id: item.id,
                paidAtMs: paidAt,
                amountZar: resolvePartPaidZar(item),
              })
            : null
        const meta = journeyPartOneMeta(asOfPost, Math.max(nowTick || 0, paidAt, Date.now()))
        multiFigs = {
          ...baseMultiFigs,
          elapsedLabel: meta.celebrationLine,
          metaLine: `${meta.paidMetaLine} · ${clockHm(paidAt)}`,
        }
      }
    }
  }
  const singleFigs = multi ? null : resolveSinglePaidFigures(item)
  const zarLabel = multiFigs?.amountLabel || singleFigs?.zarLabel || 'Paid'
  const bankShort = multiFigs?.bankShort || singleFigs?.bankShort || 'Bank'
  const accountMask = multiFigs?.accountMask || singleFigs?.accountMask || ''
  const bankLogoSrc = multiFigs?.bankLogoSrc || singleFigs?.bankLogoSrc || ''
  const celebrationLine =
    multiFigs?.elapsedLabel || singleFigs?.elapsedLabel || ''
  const headline =
    multiFigs?.headline ||
    `Paid. ${zarLabel.replace(/ /g, '\u00a0')} is in your ${bankShort} account.`
  const metaLine =
    multiFigs?.metaLine ||
    (singleFigs?.elapsedLabel
      ? `${singleFigs.elapsedLabel} · ${singleFigs.paidClock}`
      : singleFigs?.paidClock || '')

  const rootRef = useRef<HTMLElement | null>(null)
  const readySentRef = useRef(false)
  const mountAtRef = useRef(Date.now())
  const contentReadyAtRef = useRef<number | null>(null)
  const placeholderCommittedRef = useRef(liveArrival)
  const revealedRef = useRef(false)
  const arrivalScrolledRef = useRef(false)
  const celebrationTriedRef = useRef(false)

  const reduced = prefersReducedMotion()
  const allowVideo = useAllowDeskMotionVideo(online)
  const [contentReady, setContentReady] = useState(false)
  const [placeholderOn, setPlaceholderOn] = useState<boolean | null>(liveArrival ? true : null)
  const [revealed, setRevealed] = useState(false)
  const [skeletonGone, setSkeletonGone] = useState(false)
  const [downloadState, setDownloadState] = useState<'idle' | 'loading' | 'pressed'>('idle')

  const markReady = useCallback(() => {
    if (readySentRef.current) return
    readySentRef.current = true
    onReady?.()
  }, [onReady])

  const markContentReady = useCallback(() => {
    if (contentReadyAtRef.current != null) return
    contentReadyAtRef.current = Date.now()
    setContentReady(true)
  }, [])

  // Skip Paying gate for single-payment — settle routing so AI offer can follow.
  useEffect(() => {
    markFirstPayoutRoutingDone(item.id)
  }, [item.id])

  // Celebration once per payout (incl. confirmed while away → next desk open).
  const journeyCopyReady = !multi || journeys.ready
  useEffect(() => {
    if (!journeyCopyReady) return
    if (celebrationTriedRef.current) return
    celebrationTriedRef.current = true
    if (hasSeenPayoutCelebration(item.id)) {
      markPayoutCelebrationFinished(item.id)
      return
    }
    const started = startPayoutCelebration({
      payoutId: item.id,
      amountLabel: zarLabel,
      bankShort,
      accountMask,
      bankLogoSrc,
      elapsedLabel: celebrationLine,
      uid: getFirebaseAuth().currentUser?.uid ?? null,
    })
    if (!started) markPayoutCelebrationFinished(item.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id, journeyCopyReady])

  const { videoRef, hasFrames } = useDeskMotionVideo({
    src: tile.video,
    enabled: allowVideo && revealed,
    rootRef,
  })

  useEffect(() => {
    if (!liveArrival || arrivalScrolledRef.current) return
    const root = rootRef.current
    if (!root) return
    arrivalScrolledRef.current = true
    const run = () => scrollPillUnderHeader(root, !reduced)
    requestAnimationFrame(() => {
      run()
      window.setTimeout(run, 80)
    })
  }, [liveArrival, reduced])

  useEffect(() => {
    let cancelled = false
    const done = () => {
      if (!cancelled) markContentReady()
    }
    const img = new window.Image()
    img.onload = done
    img.onerror = done
    img.src = tile.poster
    if (img.complete && img.naturalWidth > 0) done()
    const fallbackTimer = window.setTimeout(done, VIDEO_READY_FALLBACK_MS)
    return () => {
      cancelled = true
      window.clearTimeout(fallbackTimer)
    }
  }, [markContentReady, tile.poster])

  useEffect(() => {
    if (revealedRef.current) return

    let cancelled = false
    let timer: number | undefined
    let fadeTimer: number | undefined

    const doReveal = (withPlaceholderFade: boolean) => {
      if (cancelled || revealedRef.current) return
      revealedRef.current = true
      setRevealed(true)
      markReady()

      if (!withPlaceholderFade) {
        setSkeletonGone(true)
        return
      }

      const fadeMs = reduced ? 220 : SKELETON_FADE_MS
      fadeTimer = window.setTimeout(() => {
        if (!cancelled) setSkeletonGone(true)
      }, fadeMs)
    }

    const ready = contentReadyAtRef.current != null || contentReady
    const elapsed = Date.now() - mountAtRef.current

    if (liveArrival) {
      placeholderCommittedRef.current = true
      setPlaceholderOn(true)
      if (!ready) {
        return () => {
          cancelled = true
        }
      }
      const wait = Math.max(0, LIVE_ARRIVAL_PLACEHOLDER_MS - elapsed)
      timer = window.setTimeout(() => doReveal(true), wait)
      return () => {
        cancelled = true
        if (timer) window.clearTimeout(timer)
        if (fadeTimer) window.clearTimeout(fadeTimer)
      }
    }

    if (ready && elapsed <= READY_SKIP_MS && !placeholderCommittedRef.current) {
      placeholderCommittedRef.current = false
      setPlaceholderOn(false)
      setSkeletonGone(true)
      doReveal(false)
      return () => {
        cancelled = true
        if (fadeTimer) window.clearTimeout(fadeTimer)
      }
    }

    if (!ready && elapsed < READY_SKIP_MS && !placeholderCommittedRef.current) {
      timer = window.setTimeout(() => {
        if (cancelled || revealedRef.current) return
        const nowReady = contentReadyAtRef.current != null
        if (nowReady) {
          placeholderCommittedRef.current = false
          setPlaceholderOn(false)
          setSkeletonGone(true)
          doReveal(false)
          return
        }
        placeholderCommittedRef.current = true
        setPlaceholderOn(true)
      }, READY_SKIP_MS - elapsed)
      return () => {
        cancelled = true
        if (timer) window.clearTimeout(timer)
        if (fadeTimer) window.clearTimeout(fadeTimer)
      }
    }

    if (!placeholderCommittedRef.current) {
      placeholderCommittedRef.current = true
      setPlaceholderOn(true)
    } else {
      setPlaceholderOn(true)
    }

    if (!ready) {
      return () => {
        cancelled = true
      }
    }

    const wait = Math.max(0, PLACEHOLDER_MIN_MS - elapsed)
    timer = window.setTimeout(() => doReveal(true), wait)
    return () => {
      cancelled = true
      if (timer) window.clearTimeout(timer)
      if (fadeTimer) window.clearTimeout(fadeTimer)
    }
  }, [contentReady, liveArrival, markReady, reduced])

  const handleProof = async (event: React.MouseEvent) => {
    event.stopPropagation()
    if (downloadState !== 'idle') return
    setDownloadState('loading')
    const startedAt = Date.now()
    try {
      await downloadPayoutProofPdf(item, deskFeed || null)
      const remaining = 700 - (Date.now() - startedAt)
      if (remaining > 0) await new Promise((r) => setTimeout(r, remaining))
      setDownloadState('pressed')
      await new Promise((r) => setTimeout(r, 480))
    } catch (error) {
      console.error('[PaidOutMessage] Failed to download proof:', error)
    } finally {
      setDownloadState('idle')
    }
  }

  const showSkeleton = placeholderOn === true && !skeletonGone
  const skeletonPaused = !online || reduced
  const proofLabel =
    downloadState === 'loading' ? 'Proof…' : downloadState === 'pressed' ? 'Saved' : 'Proof'

  return (
    <article
      ref={rootRef}
      className={styles.message}
      data-desk-item-at={item.createdAt}
      data-routing-action={item.routingAction || 'payout_confirmed'}
      data-desk-speaker={agentKey}
    >
      <div className={styles.speakerPill}>
        <SpeakerAvatar agent={agentKey} size={32} shape="circle" priority />
        <span className={styles.speakerName}>{agent.name}</span>
      </div>

      <div className={styles.tileWrap}>
        {showSkeleton ? (
          <div
            className={[styles.skeleton, revealed ? styles.skeletonFade : '']
              .filter(Boolean)
              .join(' ')}
            aria-hidden
          >
            <DeskTypingDots tone="onLavender" paused={skeletonPaused} />
          </div>
        ) : null}

        <div
          className={[styles.tile, revealed ? styles.tileVisible : styles.tileHidden].join(' ')}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.video} src={tile.poster} alt="" draggable={false} />
          {allowVideo ? (
            <video
              ref={videoRef}
              className={styles.video}
              style={hasFrames ? undefined : { opacity: 0 }}
              muted
              loop
              playsInline
              preload="metadata"
              disablePictureInPicture
              aria-hidden
            />
          ) : null}
          <div className={styles.tint} aria-hidden />
          <div className={styles.tileContent}>
            <div className={styles.copyBlock}>
              <h2 className={styles.headline}>{headline}</h2>
              <p className={styles.metaLine}>{metaLine}</p>
            </div>
            <div className={styles.videoGap} aria-hidden />
            <div className={styles.bottomRow}>
              <button
                type="button"
                className={styles.proofBtn}
                onClick={handleProof}
                disabled={downloadState !== 'idle'}
                aria-label="Download proof of payment"
              >
                <Download size={18} strokeWidth={2.4} aria-hidden />
                <span>{proofLabel}</span>
              </button>
              <div className={styles.tick} aria-hidden>
                <Check size={26} strokeWidth={2.75} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {multi ? <MultipartPayoutStream part1={item} deskFeed={feed} /> : null}
    </article>
  )
}
