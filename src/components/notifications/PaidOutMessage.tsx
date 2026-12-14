'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Download } from 'lucide-react'
import type { ActivityItem } from '@/store/activity'
import { DESK_TEAM, deskAgentFor } from '@/lib/desk/threadModel'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { useConnectivityStore } from '@/store/connectivity'
import { downloadPayoutProofPdf } from '@/lib/notifications/payoutProofPdf'
import {
  hasSeenPayoutCelebration,
  markPayoutCelebrationFinished,
  startPayoutCelebration,
} from '@/lib/notifications/payoutCelebration'
import { markFirstPayoutRoutingDone } from '@/lib/notifications/firstPayoutRoutingGate'
import { getFirebaseAuth } from '@/lib/firebase'
import { isSinglePaymentPayout, resolveSinglePaidFigures } from '@/lib/notifications/singlePaymentPayout'
import { multipartCelebrationFigures } from '@/lib/notifications/multipartPayoutStream'
import { DeskTypingDots } from '@/components/notifications/DeskTypingDots'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import { MultipartPayoutStream } from '@/components/notifications/MultipartPayoutStream'
import '@/lib/desk/deskVideoTile.css'
import styles from './PaidOutMessage.module.css'

const VIDEO_SRC = '/assets/desk/desk-paid.mp4'
const POSTER_SRC = '/assets/desk/desk-paid-poster.jpg'
const READY_SKIP_MS = 150
const PLACEHOLDER_MIN_MS = 600
const LIVE_ARRIVAL_PLACEHOLDER_MS = 800
const VIDEO_READY_FALLBACK_MS = 3000
const SKELETON_FADE_MS = 300

function canPlayMotionVideo(online: boolean): boolean {
  if (typeof window === 'undefined') return false
  if (!online) return false
  if (prefersReducedMotion()) return false
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  if (nav.connection?.saveData) return false
  const et = nav.connection?.effectiveType
  if (et === 'slow-2g' || et === '2g') return false
  return true
}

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
}: {
  item: ActivityItem
  onReady?: () => void
  liveArrival?: boolean
  deskFeed?: ActivityItem[] | null
  /** Board 87.16 — part 1 of a multi-part order. */
  multipart?: boolean
}) {
  const online = useConnectivityStore((s) => s.online)
  const agentKey = deskAgentFor(item)
  const agent = DESK_TEAM[agentKey]
  const feed = deskFeed || []
  const multi = multipart || !isSinglePaymentPayout(item)
  const multiFigs = multi ? multipartCelebrationFigures(item, feed) : null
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
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const readySentRef = useRef(false)
  const mountAtRef = useRef(Date.now())
  const contentReadyAtRef = useRef<number | null>(null)
  const placeholderCommittedRef = useRef(liveArrival)
  const revealedRef = useRef(false)
  const arrivalScrolledRef = useRef(false)
  const celebrationTriedRef = useRef(false)

  const reduced = prefersReducedMotion()
  const [inView, setInView] = useState(false)
  const [allowVideo, setAllowVideo] = useState(false)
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
  useEffect(() => {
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
  }, [item.id])

  useEffect(() => {
    setAllowVideo(canPlayMotionVideo(online))
  }, [online])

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
    let fallbackTimer: number | undefined
    let pollTimer: number | undefined

    const done = () => {
      if (!cancelled) markContentReady()
    }

    const wantVideo = canPlayMotionVideo(online)

    if (!wantVideo) {
      const img = new window.Image()
      img.onload = done
      img.onerror = done
      img.src = POSTER_SRC
      fallbackTimer = window.setTimeout(done, VIDEO_READY_FALLBACK_MS)
      return () => {
        cancelled = true
        if (fallbackTimer) window.clearTimeout(fallbackTimer)
      }
    }

    const img = new window.Image()
    img.src = POSTER_SRC

    const attach = (video: HTMLVideoElement): (() => void) => {
      if (video.readyState >= 3) {
        done()
        return () => {}
      }
      const onCanPlay = () => done()
      video.addEventListener('canplay', onCanPlay)
      video.addEventListener('loadeddata', onCanPlay)
      return () => {
        video.removeEventListener('canplay', onCanPlay)
        video.removeEventListener('loadeddata', onCanPlay)
      }
    }

    let detach: () => void = () => {}
    const video = videoRef.current
    if (video) {
      detach = attach(video)
    } else {
      pollTimer = window.setInterval(() => {
        const el = videoRef.current
        if (!el || cancelled) return
        if (pollTimer) window.clearInterval(pollTimer)
        pollTimer = undefined
        detach = attach(el)
      }, 50)
    }

    fallbackTimer = window.setTimeout(done, VIDEO_READY_FALLBACK_MS)
    return () => {
      cancelled = true
      detach()
      if (fallbackTimer) window.clearTimeout(fallbackTimer)
      if (pollTimer) window.clearInterval(pollTimer)
    }
  }, [online, allowVideo, markContentReady])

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

  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const obs = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.35 }
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (revealed && inView && allowVideo && online) {
      const play = video.play()
      if (play && typeof play.catch === 'function') play.catch(() => undefined)
    } else {
      video.pause()
    }
  }, [revealed, inView, allowVideo, online])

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
          {allowVideo ? (
            <video
              ref={videoRef}
              className={styles.video}
              src={VIDEO_SRC}
              poster={POSTER_SRC}
              muted
              loop
              playsInline
              preload="auto"
              aria-hidden
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.video} src={POSTER_SRC} alt="" draggable={false} />
          )}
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
