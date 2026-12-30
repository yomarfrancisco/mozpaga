'use client'

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import clsx from 'clsx'
import { ArrowUp, ChevronDown } from 'lucide-react'
import { SIGNUP_TILE_COPY, type SignupSide } from '@/lib/signup/signupDesignConfig'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { Landing2SideSwitch } from './Landing2SideSwitch'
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

export function Landing2Signup({
  side,
  onSideChange,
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
}) {
  const settleVideoRef = useRef<HTMLVideoElement>(null)
  const supplyVideoRef = useRef<HTMLVideoElement>(null)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    setReducedMotion(prefersReducedMotion())
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const handler = () => setReducedMotion(mq.matches)
    mq.addEventListener('change', handler)
    return () => mq.removeEventListener('change', handler)
  }, [])

  useEffect(() => {
    const videos = [settleVideoRef.current, supplyVideoRef.current]
    for (const video of videos) {
      if (!video) continue
      if (reducedMotion) video.pause()
      else video.play().catch(() => {})
    }
  }, [reducedMotion, side])

  return (
    <div className={clsx(styles.stage, countryOpen && styles.stageCountryOpen)}>
      <div className={styles.media} aria-hidden>
        {(['settle', 'supply'] as const).map((item) => (
          <div
            key={item}
            className={clsx(styles.layer, side === item && styles.layerOn)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SIDE_MEDIA[item].poster} alt="" className={styles.poster} />
            <video
              ref={item === 'settle' ? settleVideoRef : supplyVideoRef}
              src={SIDE_MEDIA[item].video}
              poster={SIDE_MEDIA[item].poster}
              className={styles.video}
              muted
              loop
              playsInline
              autoPlay={!reducedMotion}
            />
          </div>
        ))}
        <div className={styles.tint} />
      </div>
      <div className={styles.content}>
        <div className={styles.copyStack}>
          {(['settle', 'supply'] as const).map((item) => (
            <div
              key={item}
              className={clsx(styles.copyPane, side === item && styles.copyPaneOn)}
              aria-hidden={side !== item}
            >
              <h1
                id={side === item ? headlineId : undefined}
                className={styles.headline}
              >
                {SIGNUP_TILE_COPY[item].headline[0]}
                <br />
                {SIGNUP_TILE_COPY[item].headline[1]}
              </h1>
              <p className={styles.line}>
                <strong>{SIGNUP_TILE_COPY[item].lead}</strong> {SIGNUP_TILE_COPY[item].rest}
              </p>
            </div>
          ))}
        </div>
        <div className={authStyles.landingPhoneAnchor}>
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
            ) : (
              <span className={styles.switchSlot}>
                <span className={styles.switchScale}>
                  <Landing2SideSwitch side={side} onSideChange={onSideChange} />
                </span>
              </span>
            )}
          </form>
          {countryMenu}
        </div>
      </div>
    </div>
  )
}
