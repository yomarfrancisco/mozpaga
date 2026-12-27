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
  indexForFundAccountNumber,
  type FundMznAccount,
} from '@/lib/notifications/fundMznAccounts'
import { useFundMznAccounts } from '@/lib/notifications/useFundMznAccounts'
import {
  formatShortFundReference,
  formatShortNib,
} from '@/lib/notifications/fundIntroDisplay'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { deskScrollClearPx } from '@/lib/desk/deskScrollClear'
import {
  useAllowDeskMotionVideo,
  useDeskMotionVideo,
} from '@/lib/desk/useDeskMotionVideo'
import { useConnectivityStore } from '@/store/connectivity'
import { deskTileMedia } from '@/lib/desk/deskTileMedia'
import { useVideoTileDesktop } from '@/lib/desk/useVideoTileDesktop'
import { videoTileStill } from '@/lib/desk/videoTileStills'
import { DeskConfirmPill } from '@/components/notifications/DeskConfirmPill'
import { DeskTypingDots } from '@/components/notifications/DeskTypingDots'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import VideoTileMedia from '@/components/VideoTileMedia'
import '@/lib/desk/deskVideoTile.css'
import styles from './FundIntroMessage.module.css'

/** If content is ready before this, skip the placeholder (no flash). */
const READY_SKIP_MS = 150
/** Once the placeholder is committed, keep it at least this long. */
const PLACEHOLDER_MIN_MS = 600
/** Live Routing Manager arrival while desk is open. */
const LIVE_ARRIVAL_PLACEHOLDER_MS = 800
/** Reveal with poster if video still isn't playable. */
const VIDEO_READY_FALLBACK_MS = 3000
const SKELETON_FADE_MS = 300
/** Quiet beat after the tile lands so the user can take it in before the ref. */
const BUBBLE_DOTS_DELAY_MS = 5000
/** How long the bubble dots wave before the bubble pops in. */
const BUBBLE_TYPING_MS = 2000

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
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
  liveArrival = false,
}: {
  item: ActivityItem
  sellMznPerZar?: number | null
  onReady?: () => void
  /**
   * New message arriving while the desk is open (progressive reveal).
   * Always show the lavender placeholder ~800ms even if assets are warm.
   */
  liveArrival?: boolean
}) {
  const online = useConnectivityStore((s) => s.online)
  const desktop = useVideoTileDesktop()
  const tile = deskTileMedia('fund', desktop === true)
  const still = videoTileStill('fund')
  const [posterReady, setPosterReady] = useState(false)
  const fundAccounts = useFundMznAccounts()
  const [accountIdx, setAccountIdx] = useState(() =>
    indexForFundAccountNumber(item.fundAccountNumber)
  )
  const account: FundMznAccount =
    fundAccounts[accountIdx] ||
    fundAccounts[0] || {
      id: 'MOZA',
      bankShort: '',
      bankFull: '',
      tileKey: 'generic',
      recipient: '',
      nib: '',
      refCode: '',
    }
  const nib = account.nib
  const shortNib = formatShortNib(nib)
  const logoSrc = fundAccountBrandTileSrc(account)

  const referencesById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const a of fundAccounts) {
      map[a.id] = buildFundPaymentReference(a.refCode)
    }
    return map
  }, [fundAccounts])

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
  const readySentRef = useRef(false)
  const mountAtRef = useRef(Date.now())
  const contentReadyAtRef = useRef<number | null>(null)
  const placeholderCommittedRef = useRef(liveArrival)
  const revealedRef = useRef(true)

  const reduced = prefersReducedMotion()
  const allowVideo = useAllowDeskMotionVideo(online)
  const [contentReady, setContentReady] = useState(false)
  /** null = undecided (waiting up to 150ms); true = show lavender; false = skipped */
  const [placeholderOn, setPlaceholderOn] = useState<boolean | null>(liveArrival ? true : null)
  const [revealed, setRevealed] = useState(true)
  const [skeletonGone, setSkeletonGone] = useState(true)
  /**
   * Historical / reopen: bubble is final immediately (no dots).
   * Live arrival only: hidden → typing → in.
   */
  const [bubblePhase, setBubblePhase] = useState<'hidden' | 'typing' | 'in'>(
    liveArrival ? 'hidden' : 'in'
  )
  const [confirmVisible, setConfirmVisible] = useState(false)
  const refSlotRef = useRef<HTMLDivElement | null>(null)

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
    enabled: allowVideo && revealed && posterReady && desktop !== null,
    rootRef,
  })

  useEffect(() => {
    markContentReady()
    markReady()
  }, [markContentReady, markReady])

  // Decide placeholder vs skip, then reveal tile with min holds.
  // Bubble timing is separate — never cancelled by this effect's cleanup.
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

      // Historical / reopen: bubble already final; tile may still fade in.
      if (!liveArrival) {
        setBubblePhase('in')
      }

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

    // Live arrival: always lavender + dots for ~800ms, then reveal when ready.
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

    // Desk-open / existing: skip placeholder if ready within ~150ms.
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

    // Not ready yet and still inside the skip window — wait to decide.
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
  }, [contentReady, liveArrival, online, markReady, reduced])

  // Live only: after the tile lands, dots → scroll bubble into view → pop-in.
  // Own timers; cleanup never leaves the bubble missing (fixes delayed / off-screen opens).
  const liveBubbleDoneRef = useRef(!liveArrival)
  useEffect(() => {
    if (!liveArrival || !revealed || liveBubbleDoneRef.current) return

    let cancelled = false
    let bubbleInTimer: number | undefined
    const typingTimer = window.setTimeout(() => {
      if (cancelled) return
      setBubblePhase('typing')
      // Motion is the point — scroll so the user sees the slot, then the bubble.
      const root = rootRef.current
      const feed = root?.closest('[data-desk-feed]')
      if (root && feed instanceof HTMLElement && !reduced) {
        const clear = deskScrollClearPx(feed)
        const next =
          feed.scrollTop + (root.getBoundingClientRect().top - feed.getBoundingClientRect().top) - clear
        feed.scrollTo({ top: Math.max(0, next), behavior: 'smooth' })
      }
      bubbleInTimer = window.setTimeout(() => {
        if (cancelled) return
        liveBubbleDoneRef.current = true
        setBubblePhase('in')
      }, reduced ? 180 : BUBBLE_TYPING_MS)
    }, reduced ? 80 : BUBBLE_DOTS_DELAY_MS)

    return () => {
      cancelled = true
      window.clearTimeout(typingTimer)
      if (bubbleInTimer) window.clearTimeout(bubbleInTimer)
      if (!liveBubbleDoneRef.current) {
        liveBubbleDoneRef.current = true
        setBubblePhase('in')
      }
    }
  }, [liveArrival, revealed, reduced])

  const cycleAccount = useCallback(() => {
    if (fundAccounts.length < 2) return
    setAccountIdx((idx) => (idx + 1) % fundAccounts.length)
    setConfirmVisible(false)
  }, [fundAccounts.length])

  const handleCopyNib = useCallback(
    (event: ReactMouseEvent) => {
      event.stopPropagation()
      void copyText(nib).then((ok) => {
        if (ok) setConfirmVisible(true)
      })
    },
    [nib]
  )

  const skeletonPaused = !online || reduced

  return (
    <article
      ref={rootRef}
      className={styles.message}
      data-desk-item-at={item.createdAt}
      data-routing-action="fund_intro"
      data-desk-speaker="sam"
    >
      <div className={styles.speakerPill} data-desk-hero-speaker>
        <SpeakerAvatar agent="sam" size={32} shape="circle" priority />
        <span className={styles.speakerName}>{agent.name}</span>
      </div>

      <div className={styles.tileWrap}>
        <div
          data-desk-hero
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
          <VideoTileMedia
            still={still}
            mediaClassName={styles.video}
            videoRef={videoRef}
            showVideo={allowVideo && posterReady && desktop !== null}
            videoVisible={hasFrames}
            onPosterReady={() => setPosterReady(true)}
          />
          <div className={styles.tint} aria-hidden />
          <div className={styles.tileContent} data-desk-hero-copy>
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
              data-fund-nib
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

      {/* Bubble slot under the tile — historical messages paint it final immediately. */}
      <div className={styles.refSlot} ref={refSlotRef} data-fund-ref-slot data-desk-hero-follow>
        {bubblePhase === 'typing' ? (
          <div className={styles.refTyping}>
            <DeskTypingDots paused={skeletonPaused} />
          </div>
        ) : null}
        {bubblePhase === 'in' ? (
          <div
            className={[styles.refRow, liveArrival ? styles.refRowIn : ''].filter(Boolean).join(' ')}
          >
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
