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
import { DeskConfirmPill } from '@/components/notifications/DeskConfirmPill'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import styles from './FundIntroMessage.module.css'

const VIDEO_SRC = '/assets/desk/desk-fund.mp4'
const POSTER_SRC = '/assets/desk/desk-fund-poster.jpg'
const SKELETON_MIN_MS = 520

async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value)
    return true
  } catch {
    return false
  }
}

function canPlayMotionVideo(): boolean {
  if (typeof window === 'undefined') return false
  if (prefersReducedMotion()) return false
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  if (nav.connection?.saveData) return false
  if (typeof nav.onLine === 'boolean' && !nav.onLine) return false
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
}: {
  item: ActivityItem
  sellMznPerZar?: number | null
  onReady?: () => void
  /** Sole desk post: stretch the video gap so the bubble sits on the feed floor. */
  fillViewport?: boolean
}) {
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
  const skipSkeleton =
    prefersReducedMotion() ||
    (typeof item.createdAt === 'number' && Date.now() - item.createdAt > 15_000)
  const [inView, setInView] = useState(false)
  const [revealed, setRevealed] = useState(skipSkeleton)
  const [bubbleIn, setBubbleIn] = useState(skipSkeleton)
  const [confirmVisible, setConfirmVisible] = useState(false)
  const [allowVideo, setAllowVideo] = useState(false)

  const markReady = useCallback(() => {
    if (readySentRef.current) return
    readySentRef.current = true
    onReady?.()
  }, [onReady])

  useEffect(() => {
    setAllowVideo(canPlayMotionVideo())
  }, [])

  useEffect(() => {
    if (revealed) {
      markReady()
      return
    }
    const reduced = prefersReducedMotion()
    const started = Date.now()
    let cancelled = false
    const finish = () => {
      if (cancelled) return
      const wait = Math.max(0, SKELETON_MIN_MS - (Date.now() - started))
      window.setTimeout(() => {
        if (cancelled) return
        setRevealed(true)
        window.setTimeout(() => {
          if (!cancelled) setBubbleIn(true)
        }, reduced ? 0 : 120)
        markReady()
      }, reduced ? 0 : wait)
    }
    const img = new window.Image()
    img.onload = finish
    img.onerror = finish
    img.src = POSTER_SRC
    const fallback = window.setTimeout(finish, 1800)
    return () => {
      cancelled = true
      window.clearTimeout(fallback)
    }
  }, [revealed, markReady])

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
    if (revealed && inView && allowVideo) {
      const play = video.play()
      if (play && typeof play.catch === 'function') play.catch(() => undefined)
    } else {
      video.pause()
    }
  }, [revealed, inView, allowVideo])

  // Stretch the post to the feed content box so the open gap absorbs leftover height.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    if (!fillViewport) {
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
      root.style.minHeight = `${available}px`
    }
    apply()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null
    ro?.observe(feed)
    window.addEventListener('resize', apply)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', apply)
      root.style.removeProperty('min-height')
    }
  }, [fillViewport, revealed, bubbleIn])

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
        {!revealed ? (
          <div className={styles.skeleton} aria-hidden>
            <div className={styles.skeletonDots}>
              <span />
              <span />
              <span />
            </div>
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
              preload="metadata"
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

      <div
        className={[styles.refRow, bubbleIn ? styles.refRowVisible : styles.refRowHidden].join(' ')}
      >
        <SpeakerAvatar agent="sam" size={40} shape="circle" />
        <div className={styles.refBubble}>
          Use the reference <strong>{shortRef}</strong> so we can match your payment.
        </div>
      </div>

      <DeskConfirmPill
        message="NIB copied · all 21 digits"
        visible={confirmVisible}
        onHide={() => setConfirmVisible(false)}
      />
    </article>
  )
}
