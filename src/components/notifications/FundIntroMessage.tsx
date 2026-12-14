'use client'

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { Copy } from 'lucide-react'
import type { ActivityItem } from '@/store/activity'
import { DESK_TEAM } from '@/lib/desk/threadModel'
import { formatDeskRateMtPerZar } from '@/lib/desk/deskMoneyFormat'
import { MZN_PER_ZAR, sellMznPerZar } from '@/lib/mznZar'
import {
  buildFundPaymentReference,
  fundAccountBrandTileSrc,
  FUND_MZN_ACCOUNTS,
  indexForFundAccountNumber,
  type FundMznAccount,
} from '@/lib/notifications/fundMznAccounts'
import {
  formatShortFundReference,
  formatShortNib,
} from '@/lib/notifications/fundIntroDisplay'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { useConnectivityStore } from '@/store/connectivity'
import { DeskConfirmPill } from '@/components/notifications/DeskConfirmPill'
import { DeskTypingDots } from '@/components/notifications/DeskTypingDots'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import styles from './FundIntroMessage.module.css'

const VIDEO_SRC = '/assets/desk/desk-fund.mp4'
const POSTER_SRC = '/assets/desk/desk-fund-poster.jpg'
/** If content is ready before this, skip the placeholder (no flash). */
const READY_SKIP_MS = 150
/** Once the placeholder is committed, keep it at least this long. */
const PLACEHOLDER_MIN_MS = 600
/** Live Routing Manager arrival while desk is open. */
const LIVE_ARRIVAL_PLACEHOLDER_MS = 800
/** Reveal with poster if video still isn't playable. */
const VIDEO_READY_FALLBACK_MS = 3000
const SKELETON_FADE_MS = 300
/** Delay after tile reveal before the second (bubble) dots appear. */
const BUBBLE_DOTS_DELAY_MS = 250
/** How long the bubble dots wave before the bubble pops in. */
const BUBBLE_TYPING_MS = 1000

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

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

function formatRateTime(createdAt?: number): string {
  const d = createdAt && createdAt > 0 ? new Date(createdAt) : new Date()
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function mozaStoredReference(item: ActivityItem): string {
  return (
    item.paymentReference ||
    item.deskLedgerRows?.find((row) => /^reference$/i.test(row.label))?.value ||
    ''
  )
}

export function FundIntroMessage({
  item,
  sellMznPerZar: sellProp = null,
  onReady,
  fillViewport = false,
  liveArrival = false,
}: {
  item: ActivityItem
  sellMznPerZar?: number | null
  onReady?: () => void
  /** Sole desk post: stretch the video gap so the bubble sits on the feed floor. */
  fillViewport?: boolean
  /**
   * New message arriving while the desk is open (progressive reveal).
   * Always show the lavender placeholder ~800ms even if assets are warm.
   */
  liveArrival?: boolean
}) {
  const online = useConnectivityStore((s) => s.online)
  const [accountIdx, setAccountIdx] = useState(() =>
    indexForFundAccountNumber(item.fundAccountNumber)
  )
  const account: FundMznAccount =
    FUND_MZN_ACCOUNTS[accountIdx] || FUND_MZN_ACCOUNTS[0]
  const nib = account.nib
  const shortNib = formatShortNib(nib)
  const logoSrc = fundAccountBrandTileSrc(account)

  const referencesById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const a of FUND_MZN_ACCOUNTS) {
      map[a.id] = buildFundPaymentReference(a.refCode)
    }
    return map
  }, [])

  const existingMozaRef = mozaStoredReference(item)
  const reference =
    account.id === 'MOZA' && existingMozaRef
      ? existingMozaRef
      : referencesById[account.id] || buildFundPaymentReference(account.refCode)
  const shortRef = formatShortFundReference(reference)

  const liveSell =
    typeof sellProp === 'number' && sellProp > 0
      ? sellMznPerZar(sellProp)
      : sellMznPerZar(MZN_PER_ZAR)
  const rateLine = `${formatDeskRateMtPerZar(liveSell)} today · ${formatRateTime(item.createdAt)}`
  const agent = DESK_TEAM.sam

  const rootRef = useRef<HTMLElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const readySentRef = useRef(false)
  const mountAtRef = useRef(Date.now())
  const contentReadyAtRef = useRef<number | null>(null)
  const placeholderCommittedRef = useRef(liveArrival)
  const revealedRef = useRef(false)

  const reduced = prefersReducedMotion()
  const [inView, setInView] = useState(false)
  const [allowVideo, setAllowVideo] = useState(false)
  const [contentReady, setContentReady] = useState(false)
  /** null = undecided (waiting up to 150ms); true = show lavender; false = skipped */
  const [placeholderOn, setPlaceholderOn] = useState<boolean | null>(liveArrival ? true : null)
  const [revealed, setRevealed] = useState(false)
  const [skeletonGone, setSkeletonGone] = useState(false)
  const [bubblePhase, setBubblePhase] = useState<'hidden' | 'typing' | 'in'>('hidden')
  const [confirmVisible, setConfirmVisible] = useState(false)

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

  useEffect(() => {
    setAllowVideo(canPlayMotionVideo(online))
  }, [online])

  // Track when media is ready:
  // - video tile: canplay, or poster after the 3s fallback
  // - poster-only (offline / data-saver / reduced motion): poster decode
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

    // Warm poster in parallel; readiness still waits for canplay or 3s.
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
      // Video mounts after allowVideo flips — poll briefly for the element.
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

  // Decide placeholder vs skip, then reveal with min holds.
  useEffect(() => {
    if (revealedRef.current) return

    let cancelled = false
    let timer: number | undefined
    let fadeTimer: number | undefined
    let bubbleTypingTimer: number | undefined
    let bubbleInTimer: number | undefined

    const doReveal = (withPlaceholderFade: boolean) => {
      if (cancelled || revealedRef.current) return
      revealedRef.current = true
      setRevealed(true)
      markReady()

      // Already ready on open — tile + bubble immediately, no dots.
      if (!withPlaceholderFade) {
        setSkeletonGone(true)
        setBubblePhase('in')
        return
      }

      const fadeMs = reduced ? 220 : SKELETON_FADE_MS
      fadeTimer = window.setTimeout(() => {
        if (!cancelled) setSkeletonGone(true)
      }, fadeMs)
      // Second set of dots ~0.25s after tile reveal, then bubble after ~1s of dots.
      // Reduced motion: same timing, dots stay still, bubble cross-fades in CSS.
      bubbleTypingTimer = window.setTimeout(() => {
        if (cancelled) return
        setBubblePhase('typing')
        bubbleInTimer = window.setTimeout(() => {
          if (!cancelled) setBubblePhase('in')
        }, BUBBLE_TYPING_MS)
      }, fadeMs + BUBBLE_DOTS_DELAY_MS)
    }

    const ready = contentReadyAtRef.current != null || contentReady
    const elapsed = Date.now() - mountAtRef.current

    // Live arrival: always lavender + dots for ~800ms, then reveal when ready.
    if (liveArrival) {
      placeholderCommittedRef.current = true
      setPlaceholderOn(true)
      if (!ready) {
        return () => {
          cancelled = true
        }
      }
      if (!online && !ready) {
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
        if (bubbleTypingTimer) window.clearTimeout(bubbleTypingTimer)
        if (bubbleInTimer) window.clearTimeout(bubbleInTimer)
      }
    }

    // Desk-open / existing: skip placeholder if ready within ~150ms.
    if (ready && elapsed <= READY_SKIP_MS && !placeholderCommittedRef.current) {
      placeholderCommittedRef.current = false
      setPlaceholderOn(false)
      setSkeletonGone(true)
      doReveal(false)
      return () => {
        cancelled = true
        if (fadeTimer) window.clearTimeout(fadeTimer)
        if (bubbleTypingTimer) window.clearTimeout(bubbleTypingTimer)
        if (bubbleInTimer) window.clearTimeout(bubbleInTimer)
      }
    }

    // Not ready yet and still inside the skip window — wait to decide.
    if (!ready && elapsed < READY_SKIP_MS && !placeholderCommittedRef.current) {
      timer = window.setTimeout(() => {
        if (cancelled || revealedRef.current) return
        // Re-check; content may have landed in the meantime.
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
        if (bubbleTypingTimer) window.clearTimeout(bubbleTypingTimer)
        if (bubbleInTimer) window.clearTimeout(bubbleInTimer)
      }
    }

    // Commit to placeholder (past 150ms, still loading or already committed).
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
      if (bubbleTypingTimer) window.clearTimeout(bubbleTypingTimer)
      if (bubbleInTimer) window.clearTimeout(bubbleInTimer)
    }
  }, [contentReady, liveArrival, online, markReady, reduced])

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

  /*
   * Fill once: article = feed content box. Tile wrap flexes into leftover space
   * after the speaker pill and the reserved bubble slot (14px gap + bubble height).
   * Feed padding already holds 24px under the bubble. Do not remeasure when the
   * bubble fills the slot — height stays fixed.
   */
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (!fillViewport) {
      root.style.removeProperty('height')
      root.style.removeProperty('min-height')
      return
    }
    const feed = root.closest('[data-desk-feed]') as HTMLElement | null
    if (!feed) return

    const apply = () => {
      const cs = getComputedStyle(feed)
      const padT = parseFloat(cs.paddingTop) || 0
      const padB = parseFloat(cs.paddingBottom) || 0
      const available = Math.max(0, feed.clientHeight - padT - padB)
      root.style.height = `${available}px`
      root.style.minHeight = `${available}px`
    }
    apply()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null
    ro?.observe(feed)
    window.addEventListener('resize', apply)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', apply)
      root.style.removeProperty('height')
      root.style.removeProperty('min-height')
    }
  }, [fillViewport])

  const cycleAccount = useCallback(() => {
    if (FUND_MZN_ACCOUNTS.length < 2) return
    setAccountIdx((idx) => (idx + 1) % FUND_MZN_ACCOUNTS.length)
    setConfirmVisible(false)
  }, [])

  const handleCopyNib = useCallback(
    (event: ReactMouseEvent) => {
      event.stopPropagation()
      void copyText(nib).then((ok) => {
        if (ok) setConfirmVisible(true)
      })
    },
    [nib]
  )

  const showSkeleton = placeholderOn === true && !skeletonGone
  const skeletonPaused = !online || reduced

  return (
    <article
      ref={rootRef}
      className={[styles.message, fillViewport ? styles.messageFill : ''].filter(Boolean).join(' ')}
      data-desk-item-at={item.createdAt}
      data-routing-action="fund_intro"
      data-desk-speaker="sam"
    >
      <div className={styles.speakerPill}>
        <SpeakerAvatar agent="sam" size={32} shape="circle" priority />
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
          role="button"
          tabIndex={0}
          aria-label={`${account.bankFull}. Tap to switch funding account.`}
          onClick={cycleAccount}
          onKeyDown={(event: ReactKeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              cycleAccount()
            }
          }}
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
              <h2 className={styles.headline}>
                Send your meticais to {account.bankFull}.
              </h2>
              <p className={styles.rateLine}>{rateLine}</p>
            </div>
            <div className={styles.videoGap} aria-hidden />
            <button
              type="button"
              className={styles.nibStrip}
              onClick={handleCopyNib}
              aria-label="Copy NIB, all 21 digits"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={styles.bankLogo}
                src={logoSrc}
                alt=""
                width={30}
                height={30}
                draggable={false}
              />
              <span className={styles.nibValue}>{shortNib}</span>
              <Copy className={styles.copyIcon} size={18} strokeWidth={2.25} aria-hidden />
            </button>
          </div>
        </div>
      </div>

      {/* Reserved from first paint — empty / typing / bubble; tile height never jumps. */}
      <div className={styles.refSlot}>
        {bubblePhase === 'typing' ? (
          <div className={styles.refTyping}>
            <DeskTypingDots paused={skeletonPaused} />
          </div>
        ) : null}
        {bubblePhase === 'in' ? (
          <div className={[styles.refRow, styles.refRowIn].join(' ')}>
            <SpeakerAvatar agent="sam" size={40} shape="circle" />
            <div className={styles.refBubble}>
              Use the reference <strong>{shortRef}</strong> so we can match your payment.
            </div>
          </div>
        ) : null}
      </div>

      <DeskConfirmPill
        message="NIB copied · all 21 digits"
        visible={confirmVisible}
        onHide={() => setConfirmVisible(false)}
      />
    </article>
  )
}
