'use client'

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react'
import clsx from 'clsx'
import { ArrowUp, ChevronDown } from 'lucide-react'
import { DeskMark } from '@/components/icons/DeskMark'
import ghostStyles from '@/components/icons/PhantomGhostIcon.module.css'
import { prefersReducedMotion } from '@/lib/deskSnap'
import type { SignupSide } from '@/lib/signup/signupDesignConfig'
import authStyles from './AuthModal.module.css'
import styles from './Landing2Signup.module.css'

const SIDE_MEDIA = {
  settle: {
    video: '/assets/tsdeck/videos/tile-money-tall.mp4',
    poster: '/assets/tsdeck/videos/tile-money-tall-poster.jpg',
  },
  supply: {
    video: '/assets/tsdeck/videos/tile-skyline-tall.mp4',
    poster: '/assets/tsdeck/videos/tile-skyline-tall-poster.jpg',
  },
} as const

/** Landing2 copy. Supply headline differs from `/`, which still says Imports paid. */
const LANDING2_COPY = {
  settle: {
    headline: ['Meticais in.', 'Dollars out.'] as const,
    lead: 'For FX operators.',
    rest: "Dollars delivered where banks and stablecoins can't.",
  },
  supply: {
    headline: ['Stablecoins in.', 'US$ deployed.'] as const,
    lead: 'For agents.',
    rest: 'Programmable liquidity for closed-currency markets.',
  },
} as const

const GHOST_BODY =
  'M133.12 200.08c-12.94 19.82-34.61 44.9-63.46 44.9-13.63 0-26.74-5.61-26.74-30 0-62.09 84.78-158.22 163.44-158.22 44.75 0 62.58 31.05 62.58 66.31 0 45.26-29.36 97-58.56 97-9.26 0-13.8-5.08-13.8-13.15q0-3.16 1.04-6.84c-9.96 17.01-29.2 32.8-47.2 32.8-13.1 0-19.75-8.25-19.75-19.82 0-4.21.87-8.6 2.45-12.98'

const GHOST_EYE_LEFT =
  'M200.88 121.84c0 10.28-6.06 15.42-12.85 15.42-6.88 0-12.84-5.14-12.84-15.41s5.96-15.42 12.84-15.42c6.78 0 12.85 5.14 12.85 15.41'

const GHOST_EYE_RIGHT =
  'M239.4 121.84c0 10.28-6.06 15.42-12.84 15.42-6.88 0-12.84-5.14-12.84-15.41s5.96-15.42 12.84-15.42c6.78 0 12.84 5.14 12.84 15.41'

/**
 * Home ghost geometry and blink/float, with lavender eyes so the mark reads
 * on the video tile. Home PhantomGhostIcon stays unchanged.
 */
function Landing2Ghost({
  box,
  float,
}: {
  box: number
  float: boolean
}) {
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)
  const liftPx = box * (1 / 40)

  useEffect(() => {
    const sync = () => setPaused(document.visibilityState === 'hidden')
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])

  useEffect(() => {
    setReduced(prefersReducedMotion())
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMq = () => setReduced(mq.matches)
    mq.addEventListener('change', onMq)
    return () => mq.removeEventListener('change', onMq)
  }, [])

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="18 22 92 84"
      width={box}
      height={box}
      className={ghostStyles.root}
      aria-hidden
      focusable="false"
      data-animate=""
      data-float={float ? '' : undefined}
      data-paused={paused ? '' : undefined}
      data-reduced={reduced ? '' : undefined}
      style={{ ['--ghost-lift' as string]: `${liftPx}px` } as CSSProperties}
    >
      <g transform="scale(0.414239482)">
        <path fill="#ffffff" d={GHOST_BODY} />
        <path className={ghostStyles.eye} d={GHOST_EYE_LEFT} fill="#AB9FF2" />
        <path className={ghostStyles.eye} d={GHOST_EYE_RIGHT} fill="#AB9FF2" />
      </g>
    </svg>
  )
}

function SideMark({
  side,
  open,
  lampSize,
  ghostSize,
}: {
  side: SignupSide
  open: boolean
  lampSize: number
  ghostSize: number
}) {
  if (side === 'settle') {
    return (
      <span className={clsx(styles.lamp, open && styles.lampAlive)}>
        <DeskMark
          size={lampSize}
          motion={open ? 'waiting' : 'idle'}
          eye="#AB9FF2"
        />
      </span>
    )
  }
  return <Landing2Ghost box={ghostSize} float />
}

export function Landing2Signup({
  side,
  onSideChange,
  switchedOffStrip = false,
  phoneCountryFlag,
  phoneCountryDial,
  phoneCountryLabel,
  phoneNumber,
  phoneNumberFormatted,
  phonePlaceholder,
  phoneInputWide,
  onPhoneChange,
  onPhonePaste,
  onPhoneSubmit,
  onCountryClick,
  countryOpen,
  countryMenu,
  showSubmit,
  canSubmit,
  isSubmitting,
  phoneInputRef,
  headlineId,
}: {
  side: SignupSide
  onSideChange: (side: SignupSide) => void
  phoneCountryFlag: ReactNode
  phoneCountryDial: string
  phoneCountryLabel: string
  phoneNumber: string
  phoneNumberFormatted: string
  phonePlaceholder: string
  phoneInputWide: boolean
  onPhoneChange: (value: string) => void
  onPhonePaste: (e: React.ClipboardEvent<HTMLInputElement>) => void
  onPhoneSubmit: (e: React.FormEvent) => void
  onCountryClick: () => void
  countryOpen: boolean
  countryMenu?: ReactNode
  showSubmit: boolean
  canSubmit: boolean
  isSubmitting: boolean
  phoneInputRef: RefObject<HTMLInputElement>
  headlineId: string
  /** `/landing2` follow-up: lower text and a darker closed strip. `/` stays on the current look. */
  switchedOffStrip?: boolean
}) {
  const settleVideoRef = useRef<HTMLVideoElement>(null)
  const supplyVideoRef = useRef<HTMLVideoElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const settleSlotRef = useRef<HTMLDivElement>(null)
  const supplySlotRef = useRef<HTMLDivElement>(null)
  const fieldWrapRef = useRef<HTMLDivElement>(null)
  const [reducedMotion, setReducedMotion] = useState(false)
  const [animating, setAnimating] = useState(false)
  const [desktop, setDesktop] = useState(false)
  const [compact, setCompact] = useState(false)
  const swapTimer = useRef<number>(0)
  const fieldId = useId()

  useEffect(() => {
    setReducedMotion(prefersReducedMotion())
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handler = () => setReducedMotion(mq.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1200px)')
    const sync = () => setDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  // Phone: size the tile stack to the visible sheet as it opens. Keep that
  // height if the browser toolbar hides on scroll; shrink only when the
  // keyboard or a shorter viewport would hide the phone field.
  useLayoutEffect(() => {
    const root = rootRef.current
    const shell = root?.parentElement
    if (!root || !shell) return

    const desktopMq = window.matchMedia('(min-width: 1200px)')
    let openVisible = 0

    const visibleSheetHeight = () => {
      const sheet = shell.closest('.as-sheet') as HTMLElement | null
      const sheetH = sheet?.clientHeight || shell.clientHeight
      const vv = window.visualViewport
      if (!vv) return sheetH
      const logoTop =
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(
            '--gob-logo-top'
          )
        ) || 38
      // Layout height, not the slide-up transform. Keyboard shrinks the
      // visual viewport; a hiding toolbar must not grow the tiles.
      const visible = Math.min(
        sheetH,
        Math.max(0, vv.height - Math.max(0, logoTop - vv.offsetTop))
      )
      return visible
    }

    const apply = (resetOpen: boolean) => {
      if (desktopMq.matches) {
        shell.style.removeProperty('--signup-tiles-h')
        openVisible = 0
        return
      }
      const visible = visibleSheetHeight()
      if (visible < 160) return
      if (resetOpen || openVisible <= 0) openVisible = visible
      const layoutVisible = Math.min(openVisible, visible)
      const padTop = parseFloat(getComputedStyle(shell).paddingTop) || 82
      const tiles = Math.max(0, Math.round(layoutVisible - padTop - 16))
      shell.style.setProperty('--signup-tiles-h', `${tiles}px`)

      const field = phoneInputRef.current
      const openTile = root.querySelector<HTMLElement>(`.${styles.tileOpen}`)
      if (field && openTile) {
        const fieldBox = field.getBoundingClientRect()
        const tileBox = openTile.getBoundingClientRect()
        const vv = window.visualViewport
        const visibleBottom = vv ? vv.offsetTop + vv.height : window.innerHeight
        const limit = Math.min(tileBox.bottom - 12, visibleBottom - 8)
        setCompact((was) => {
          if (fieldBox.bottom > limit + 1) return true
          if (was && tiles < 640) return true
          return false
        })
      }

      if (field && document.activeElement === field) {
        field.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      }
    }

    apply(true)
    const settle = window.setTimeout(() => apply(openVisible <= 0), 420)

    const onViewport = () => apply(false)
    const onOrient = () => apply(true)
    const vv = window.visualViewport
    window.addEventListener('resize', onViewport)
    window.addEventListener('orientationchange', onOrient)
    vv?.addEventListener('resize', onViewport)
    vv?.addEventListener('scroll', onViewport)
    desktopMq.addEventListener('change', onOrient)

    return () => {
      window.clearTimeout(settle)
      window.removeEventListener('resize', onViewport)
      window.removeEventListener('orientationchange', onOrient)
      vv?.removeEventListener('resize', onViewport)
      vv?.removeEventListener('scroll', onViewport)
      desktopMq.removeEventListener('change', onOrient)
      shell.style.removeProperty('--signup-tiles-h')
    }
  }, [phoneInputRef])

  const parkVideo = (video: HTMLVideoElement | null) => {
    if (!video) return
    video.pause()
    const rest = () => {
      try {
        video.currentTime = 0
      } catch {
        /* first frame may not be seekable yet */
      }
    }
    if (video.readyState >= 1) rest()
    else video.addEventListener('loadedmetadata', rest, { once: true })
  }

  useEffect(() => {
    const videos = [settleVideoRef.current, supplyVideoRef.current]
    for (const video of videos) {
      if (!video) continue
      if (reducedMotion) parkVideo(video)
      else video.play().catch(() => {})
    }
  }, [reducedMotion])

  const placeField = useCallback(() => {
    const root = rootRef.current
    const slot = (side === 'settle' ? settleSlotRef : supplySlotRef).current
    const field = fieldWrapRef.current
    if (!root || !slot || !field) return
    const rootBox = root.getBoundingClientRect()
    const slotBox = slot.getBoundingClientRect()
    field.style.top = `${slotBox.top - rootBox.top}px`
    field.style.left = `${slotBox.left - rootBox.left}px`
    field.style.width = `${slotBox.width}px`
    field.style.height = `${slotBox.height}px`
  }, [side])

  useLayoutEffect(() => {
    placeField()
  }, [placeField, desktop, showSubmit, phoneNumberFormatted, countryOpen, compact])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const observer = new ResizeObserver(() => placeField())
    observer.observe(root)
    window.addEventListener('resize', placeField)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', placeField)
    }
  }, [placeField])

  useEffect(() => {
    if (!animating || reducedMotion) {
      placeField()
      return
    }
    let raf = 0
    const started = performance.now()
    const tick = (now: number) => {
      placeField()
      if (now - started < 540) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [animating, reducedMotion, placeField, side])

  useEffect(() => () => window.clearTimeout(swapTimer.current), [])

  const openSide = (next: SignupSide) => {
    if (next === side || animating) return
    setAnimating(true)
    onSideChange(next)
    window.clearTimeout(swapTimer.current)
    swapTimer.current = window.setTimeout(
      () => setAnimating(false),
      reducedMotion ? 0 : 500
    )
  }

  const lampOpen = desktop ? 44 : 36
  const ghostOpen = desktop ? 35 : 29
  const lampStrip = desktop ? 36 : 30
  const ghostStrip = desktop ? 29 : 24

  const renderTile = (item: SignupSide) => {
    const open = side === item
    const copy = LANDING2_COPY[item]
    return (
      <div
        key={item}
        className={clsx(styles.tile, open && styles.tileOpen)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={SIDE_MEDIA[item].poster}
          alt=""
          className={styles.tilePoster}
          draggable={false}
        />
        <video
          ref={item === 'settle' ? settleVideoRef : supplyVideoRef}
          src={SIDE_MEDIA[item].video}
          poster={SIDE_MEDIA[item].poster}
          className={styles.tileVideo}
          muted
          loop
          playsInline
          autoPlay={!reducedMotion}
          aria-hidden
        />
        <div className={styles.tileTint} aria-hidden />

        <div
          className={clsx(styles.tileContent, open && styles.tileContentVisible)}
          aria-hidden={!open}
        >
          <span className={styles.markRow}>
            <SideMark
              side={item}
              open={open}
              lampSize={lampOpen}
              ghostSize={ghostOpen}
            />
          </span>
          <h1
            id={open ? headlineId : undefined}
            className={styles.headline}
          >
            {copy.headline[0]}
            <br />
            {copy.headline[1]}
          </h1>
          <p className={styles.line}>
            <strong>{copy.lead}</strong> {copy.rest}
          </p>
          <div
            ref={item === 'settle' ? settleSlotRef : supplySlotRef}
            className={styles.phoneSlot}
            aria-hidden
          />
        </div>

        <button
          type="button"
          className={clsx(styles.strip, !open && styles.stripVisible)}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => openSide(item)}
          aria-label={item === 'settle' ? 'Settle payments' : 'Supply USDC'}
          aria-hidden={open}
          tabIndex={open ? -1 : 0}
        >
          <span className={styles.stripMark}>
            <SideMark
              side={item}
              open={false}
              lampSize={lampStrip}
              ghostSize={ghostStrip}
            />
          </span>
        </button>
      </div>
    )
  }

  return (
    <div
      ref={rootRef}
      className={clsx(
        styles.root,
        switchedOffStrip && styles.switchedOff,
        animating && styles.animating,
        compact && styles.compact,
        countryOpen && styles.rootCountryOpen
      )}
      data-reduced={reducedMotion ? '' : undefined}
    >
      {renderTile('settle')}
      {renderTile('supply')}

      <div
        ref={fieldWrapRef}
        className={styles.phoneFieldWrap}
      >
        <form
          className={clsx(styles.field, showSubmit && styles.fieldSubmit)}
          onSubmit={onPhoneSubmit}
        >
          <button
            type="button"
            className={authStyles.landingPhonePrefix}
            onClick={onCountryClick}
            aria-label={`Country ${phoneCountryLabel}. Choose your country`}
            aria-haspopup="dialog"
            aria-expanded={countryOpen}
          >
            {phoneCountryFlag}
            <span className={authStyles.landingPhoneCode}>{phoneCountryDial}</span>
            <ChevronDown
              className={authStyles.landingPhoneChevron}
              strokeWidth={2.4}
              aria-hidden
            />
          </button>
          <span className={authStyles.landingPhoneDivider} aria-hidden />
          <input
            ref={phoneInputRef}
            id={fieldId}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            name="phoneNational"
            className={clsx(
              authStyles.landingPhoneInput,
              phoneInputWide && authStyles.landingPhoneInputWide,
              styles.input
            )}
            value={phoneNumberFormatted}
            onChange={(e) => onPhoneChange(e.target.value)}
            onPaste={onPhonePaste}
            placeholder={phonePlaceholder}
            aria-label={`${phoneCountryLabel} mobile number`}
          />
          {showSubmit ? (
            <button
              type="submit"
              className={authStyles.landingPhoneSubmit}
              aria-label={isSubmitting ? 'Sending code' : 'Continue'}
              disabled={!canSubmit}
              aria-busy={isSubmitting}
            >
              <ArrowUp className={authStyles.landingPhoneSubmitIcon} />
            </button>
          ) : null}
        </form>
        {countryMenu}
      </div>
    </div>
  )
}
