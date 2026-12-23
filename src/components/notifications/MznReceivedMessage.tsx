'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import type { ActivityItem } from '@/store/activity'
import { DESK_TEAM, deskAgentFor } from '@/lib/desk/threadModel'
import {
  formatDeskBoardMzn,
  formatDeskBoardZar,
  formatDeskRateMtPerZar,
  parseDeskMoneyToken,
} from '@/lib/desk/deskMoneyFormat'
import { DAILY_LIQUID_ZAR_CAP } from '@/lib/fx/transitDayClock'
import { MZN_PER_ZAR, mznToZar, sellMznPerZar } from '@/lib/mznZar'
import { prefersReducedMotion } from '@/lib/deskSnap'
import {
  useAllowDeskMotionVideo,
  useDeskMotionVideo,
} from '@/lib/desk/useDeskMotionVideo'
import { useConnectivityStore } from '@/store/connectivity'
import { deskTileMedia } from '@/lib/desk/deskTileMedia'
import { useDesktopLayout } from '@/lib/desk/useDesktopLayout'
import { DeskTypingDots } from '@/components/notifications/DeskTypingDots'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import '@/lib/desk/deskVideoTile.css'
import styles from './MznReceivedMessage.module.css'

const READY_SKIP_MS = 150
const PLACEHOLDER_MIN_MS = 600
const LIVE_ARRIVAL_PLACEHOLDER_MS = 800
const VIDEO_READY_FALLBACK_MS = 3000
const SKELETON_FADE_MS = 300

function formatRateTime(createdAt?: number): string {
  const d = createdAt && createdAt > 0 ? new Date(createdAt) : new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function resolveTotalMzn(item: ActivityItem): number {
  if (typeof item.amount?.value === 'number' && item.amount.value > 0) {
    return Math.abs(item.amount.value)
  }
  const totalRow = item.deskLedgerRows?.find((row) => /^Total today$/i.test(row.label))
  const fromTotal = parseDeskMoneyToken(totalRow?.value)
  if (fromTotal && fromTotal > 0) return fromTotal
  const sum = (item.deskLedgerRows || []).reduce((acc, row) => {
    if (/^Total today$/i.test(row.label)) return acc
    const n = parseDeskMoneyToken(row.value)
    return acc + (n && n > 0 ? n : 0)
  }, 0)
  return sum > 0 ? Math.round(sum * 100) / 100 : 0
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

export function MznReceivedMessage({
  item,
  sellMznPerZar: sellProp = null,
  onReady,
  liveArrival = false,
}: {
  item: ActivityItem
  sellMznPerZar?: number | null
  onReady?: () => void
  /** Progressive-reveal entrance while the desk is already open. */
  liveArrival?: boolean
}) {
  const online = useConnectivityStore((s) => s.online)
  const desktop = useDesktopLayout()
  const tile = deskTileMedia('received', desktop)
  const agentKey = deskAgentFor(item)
  const agent = DESK_TEAM[agentKey]

  const totalMzn = resolveTotalMzn(item)
  const liveSell =
    typeof sellProp === 'number' && sellProp > 0
      ? sellMznPerZar(sellProp)
      : sellMznPerZar(MZN_PER_ZAR)
  const totalZar = mznToZar(totalMzn, liveSell)
  /** Over the daily liquid cap → pays out in parts (logic unchanged; copy only). */
  const paysOutInParts = totalZar > DAILY_LIQUID_ZAR_CAP + 0.005
  const headline =
    totalMzn > 0 ? `${formatDeskBoardMzn(totalMzn)} received.` : 'Mt received.'
  const metaLine = `At Moza Banco · ${formatDeskRateMtPerZar(liveSell)} · ${formatRateTime(item.createdAt)}`
  const zarLine = formatDeskBoardZar(totalZar)
  const zarLabel = paysOutInParts ? 'ready · pays out in parts' : 'ready to pay out'

  const rootRef = useRef<HTMLElement | null>(null)
  const readySentRef = useRef(false)
  const mountAtRef = useRef(Date.now())
  const contentReadyAtRef = useRef<number | null>(null)
  const placeholderCommittedRef = useRef(liveArrival)
  const revealedRef = useRef(false)
  const arrivalScrolledRef = useRef(false)

  const reduced = prefersReducedMotion()
  const allowVideo = useAllowDeskMotionVideo(online)
  const [contentReady, setContentReady] = useState(false)
  const [placeholderOn, setPlaceholderOn] = useState<boolean | null>(liveArrival ? true : null)
  const [revealed, setRevealed] = useState(false)
  const [skeletonGone, setSkeletonGone] = useState(false)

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

  const showSkeleton = placeholderOn === true && !skeletonGone
  const skeletonPaused = !online || reduced

  return (
    <article
      ref={rootRef}
      className={styles.message}
      data-desk-item-at={item.createdAt}
      data-routing-action={item.routingAction || 'bank_notice'}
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
            <div className={styles.bottomBlock}>
              <p className={styles.zarAmount}>{zarLine}</p>
              <p className={styles.zarLabel}>{zarLabel}</p>
            </div>
          </div>
          <div className={styles.tick} aria-hidden>
            <Check size={26} strokeWidth={2.75} />
          </div>
        </div>
      </div>
    </article>
  )
}
