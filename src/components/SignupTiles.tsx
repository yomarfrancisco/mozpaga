'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import clsx from 'clsx'
import { ChevronDown, ArrowUp } from 'lucide-react'
import { DeskMark } from '@/components/icons/DeskMark'
import { PhantomGhostIcon } from '@/components/icons/PhantomGhostIcon'
import { SIGNUP_TILE_COPY, type SignupSide } from '@/lib/signup/signupDesignConfig'
import { prefersReducedMotion } from '@/lib/deskSnap'
import styles from './SignupTiles.module.css'

/** Video stills for each tile */
const TILE_STILLS = {
  settle: {
    video: '/assets/tsdeck/videos/tile-money-tall.mp4',
    poster: '/assets/tsdeck/videos/tile-money-tall-poster.jpg',
  },
  supply: {
    video: '/assets/tsdeck/videos/tile-skyline-tall.mp4',
    poster: '/assets/tsdeck/videos/tile-skyline-tall-poster.jpg',
  },
} as const

interface SignupTilesProps {
  initialSide: SignupSide
  phoneCountryFlag: React.ReactNode
  phoneCountryDial: string
  phoneNumber: string
  phoneNumberFormatted: string
  phonePlaceholder: string
  onPhoneChange: (value: string) => void
  onPhonePaste: (e: React.ClipboardEvent<HTMLInputElement>) => void
  onPhoneSubmit: (e: React.FormEvent) => void
  onCountryClick: () => void
  canSubmit: boolean
  isSubmitting: boolean
  phoneSubmitted: boolean
  onSideChange?: (side: SignupSide) => void
  phoneInputRef?: React.RefObject<HTMLInputElement>
}

export function SignupTiles({
  initialSide,
  phoneCountryFlag,
  phoneCountryDial,
  phoneNumber,
  phoneNumberFormatted,
  phonePlaceholder,
  onPhoneChange,
  onPhonePaste,
  onPhoneSubmit,
  onCountryClick,
  canSubmit,
  isSubmitting,
  phoneSubmitted,
  onSideChange,
  phoneInputRef,
}: SignupTilesProps) {
  const [openSide, setOpenSide] = useState<SignupSide>(initialSide)
  const [isAnimating, setIsAnimating] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const settleVideoRef = useRef<HTMLVideoElement>(null)
  const supplyVideoRef = useRef<HTMLVideoElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setReducedMotion(prefersReducedMotion())
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handler = () => setReducedMotion(mq.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  useEffect(() => {
    setOpenSide(initialSide)
  }, [initialSide])

  const handleSwap = useCallback(() => {
    if (isAnimating || phoneSubmitted) return
    const nextSide = openSide === 'settle' ? 'supply' : 'settle'
    setIsAnimating(true)
    setOpenSide(nextSide)
    onSideChange?.(nextSide)

    const duration = reducedMotion ? 0 : 500
    setTimeout(() => setIsAnimating(false), duration)
  }, [openSide, isAnimating, phoneSubmitted, onSideChange, reducedMotion])

  useEffect(() => {
    const openVideo = openSide === 'settle' ? settleVideoRef.current : supplyVideoRef.current
    const closedVideo = openSide === 'settle' ? supplyVideoRef.current : settleVideoRef.current

    if (openVideo) {
      openVideo.play().catch(() => {})
    }
    if (closedVideo) {
      closedVideo.pause()
    }
  }, [openSide])

  const settleOpen = openSide === 'settle'
  const supplyOpen = openSide === 'supply'

  const copy = SIGNUP_TILE_COPY[openSide]

  const tileStyle = (open: boolean): CSSProperties => ({
    flexGrow: open ? 1 : 0,
    flexBasis: open ? 'auto' : (phoneSubmitted ? '0px' : '104px'),
    opacity: phoneSubmitted && !open ? 0 : 1,
    pointerEvents: phoneSubmitted && !open ? 'none' : 'auto',
  })

  return (
    <div
      ref={rootRef}
      className={clsx(styles.root, isAnimating && styles.animating)}
      data-reduced={reducedMotion ? '' : undefined}
    >
      {/* Settle tile (always on top) */}
      <div
        className={clsx(styles.tile, settleOpen && styles.tileOpen)}
        style={tileStyle(settleOpen)}
      >
        <img
          src={TILE_STILLS.settle.poster}
          alt=""
          className={styles.tilePoster}
          draggable={false}
        />
        <video
          ref={settleVideoRef}
          src={TILE_STILLS.settle.video}
          poster={TILE_STILLS.settle.poster}
          className={clsx(styles.tileVideo, settleOpen && styles.tileVideoActive)}
          muted
          loop
          playsInline
          aria-hidden
        />
        <div className={styles.tileTint} aria-hidden />

        {/* Open content */}
        <div
          className={clsx(styles.tileContent, settleOpen && styles.tileContentVisible)}
          aria-hidden={!settleOpen}
        >
          <h1 className={styles.headline}>
            {SIGNUP_TILE_COPY.settle.headline[0]}
            <br />
            {SIGNUP_TILE_COPY.settle.headline[1]}
          </h1>
          <p className={styles.copy}>
            <strong>{SIGNUP_TILE_COPY.settle.lead}</strong> {SIGNUP_TILE_COPY.settle.rest}
          </p>
          {settleOpen && (
            <form className={styles.phoneField} onSubmit={onPhoneSubmit}>
              <button
                type="button"
                className={styles.phonePrefix}
                onClick={onCountryClick}
                aria-label="Choose your country"
              >
                {phoneCountryFlag}
                <span className={styles.phoneCode}>{phoneCountryDial}</span>
                <ChevronDown className={styles.phoneChevron} strokeWidth={2.4} aria-hidden />
              </button>
              <span className={styles.phoneDivider} aria-hidden />
              <input
                ref={phoneInputRef}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                className={styles.phoneInput}
                value={phoneNumberFormatted}
                onChange={(e) => onPhoneChange(e.target.value)}
                onPaste={onPhonePaste}
                placeholder={phonePlaceholder}
                aria-label="Mobile number"
              />
              {phoneNumber.length >= 7 && (
                <button
                  type="submit"
                  className={styles.phoneSubmit}
                  disabled={!canSubmit}
                  aria-label={isSubmitting ? 'Sending code' : 'Continue'}
                  aria-busy={isSubmitting}
                >
                  <ArrowUp className={styles.phoneSubmitIcon} />
                </button>
              )}
            </form>
          )}
        </div>

        {/* Strip content */}
        <button
          type="button"
          className={clsx(styles.strip, !settleOpen && styles.stripVisible)}
          onClick={handleSwap}
          aria-label="Settle payments"
          aria-hidden={settleOpen}
          tabIndex={settleOpen ? -1 : 0}
        >
          <span className={styles.stripHeadline}>
            {SIGNUP_TILE_COPY.settle.headline[0]}
            <br />
            {SIGNUP_TILE_COPY.settle.headline[1]}
          </span>
        </button>

        {/* Mark */}
        <div className={clsx(styles.mark, settleOpen && styles.markActive)}>
          <span className={clsx(styles.markCircle, settleOpen && styles.markCircleActive)}>
            <DeskMark size={settleOpen ? 50 : 40} eye={settleOpen ? '#AB9FF2' : 'rgba(255,255,255,0.22)'} />
          </span>
        </div>
      </div>

      {/* Supply tile (always below) */}
      <div
        className={clsx(styles.tile, supplyOpen && styles.tileOpen)}
        style={tileStyle(supplyOpen)}
      >
        <img
          src={TILE_STILLS.supply.poster}
          alt=""
          className={styles.tilePoster}
          draggable={false}
        />
        <video
          ref={supplyVideoRef}
          src={TILE_STILLS.supply.video}
          poster={TILE_STILLS.supply.poster}
          className={clsx(styles.tileVideo, supplyOpen && styles.tileVideoActive)}
          muted
          loop
          playsInline
          aria-hidden
        />
        <div className={styles.tileTint} aria-hidden />

        {/* Open content */}
        <div
          className={clsx(styles.tileContent, supplyOpen && styles.tileContentVisible)}
          aria-hidden={!supplyOpen}
        >
          <h1 className={styles.headline}>
            {SIGNUP_TILE_COPY.supply.headline[0]}
            <br />
            {SIGNUP_TILE_COPY.supply.headline[1]}
          </h1>
          <p className={styles.copy}>
            <strong>{SIGNUP_TILE_COPY.supply.lead}</strong> {SIGNUP_TILE_COPY.supply.rest}
          </p>
          {supplyOpen && (
            <form className={styles.phoneField} onSubmit={onPhoneSubmit}>
              <button
                type="button"
                className={styles.phonePrefix}
                onClick={onCountryClick}
                aria-label="Choose your country"
              >
                {phoneCountryFlag}
                <span className={styles.phoneCode}>{phoneCountryDial}</span>
                <ChevronDown className={styles.phoneChevron} strokeWidth={2.4} aria-hidden />
              </button>
              <span className={styles.phoneDivider} aria-hidden />
              <input
                ref={phoneInputRef}
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                className={styles.phoneInput}
                value={phoneNumberFormatted}
                onChange={(e) => onPhoneChange(e.target.value)}
                onPaste={onPhonePaste}
                placeholder={phonePlaceholder}
                aria-label="Mobile number"
              />
              {phoneNumber.length >= 7 && (
                <button
                  type="submit"
                  className={styles.phoneSubmit}
                  disabled={!canSubmit}
                  aria-label={isSubmitting ? 'Sending code' : 'Continue'}
                  aria-busy={isSubmitting}
                >
                  <ArrowUp className={styles.phoneSubmitIcon} />
                </button>
              )}
            </form>
          )}
        </div>

        {/* Strip content */}
        <button
          type="button"
          className={clsx(styles.strip, !supplyOpen && styles.stripVisible)}
          onClick={handleSwap}
          aria-label="Supply USDC"
          aria-hidden={supplyOpen}
          tabIndex={supplyOpen ? -1 : 0}
        >
          <span className={styles.stripHeadline}>
            {SIGNUP_TILE_COPY.supply.headline[0]}
            <br />
            {SIGNUP_TILE_COPY.supply.headline[1]}
          </span>
        </button>

        {/* Mark */}
        <div className={clsx(styles.mark, supplyOpen && styles.markActive)}>
          <span className={clsx(styles.markCircle, supplyOpen && styles.markCircleActive)}>
            <PhantomGhostIcon width={supplyOpen ? 40 : 32} />
          </span>
        </div>
      </div>
    </div>
  )
}

export default SignupTiles
