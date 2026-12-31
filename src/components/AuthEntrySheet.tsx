/**
 * AuthEntrySheet - Sign-in method selection sheet
 *
 * First screen in auth flow - shows Google option and username/phone input.
 * Uses same background image and styling as password auth sheet.
 */

'use client'

import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Image from 'next/image'
import clsx from 'clsx'
import { ArrowUp, BookOpen, Check, ChevronDown, Github, Mail } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { useFirebaseAuth } from '@/hooks/useFirebaseAuth'
import { useNotificationStore } from '@/store/notifications'
import { usePhoneSignals } from '@/hooks/usePhoneSignals'
import { mapTwilioCallableError, twilioSendOtp } from '@/lib/auth/twilioPhoneAuth'
import {
  LANDING_PHONE_CORRIDOR,
  LANDING_PHONE_COUNTRIES,
  LANDING_PHONE_ORDER,
  type LandingPhoneCountry,
  formatLandingNationalDigits,
  isLandingPhoneCountry,
  normalizeLandingNational,
  parseLandingPhonePaste,
  resolveDefaultLandingPhoneCountry,
  storeLandingPhoneCountry,
} from '@/lib/phone/landingPhoneCountries'
import { deskSnapMs } from '@/lib/deskSnap'
import {
  useAllowDeskMotionVideo,
  useDeskMotionVideo,
} from '@/lib/desk/useDeskMotionVideo'
import { DESKTOP_LAYOUT_MQ } from '@/lib/desk/useDesktopLayout'
import { useVideoTileDesktop } from '@/lib/desk/useVideoTileDesktop'
import { videoTileStill } from '@/lib/desk/videoTileStills'
import { MozambiqueFlag, SouthAfricaFlag } from './LandingPhoneFlags'
import { useConnectivityStore } from '@/store/connectivity'
import { useHomeArrivalStore } from '@/store/homeArrival'
import { useDeskChromeStore } from '@/store/deskChrome'
import ActionSheet from './ActionSheet'
import SignupCodeStep from './SignupCodeStep'
import LandingSignupCopy from './LandingSignupCopy'
import VideoTileMedia from './VideoTileMedia'
import SignupTiles from './SignupTiles'
import { Landing2Signup } from './Landing2Signup'
import {
  SIGNUP_DESIGN,
  resolveInitialSignupSide,
  type SignupSide,
} from '@/lib/signup/signupDesignConfig'
import styles from './AuthModal.module.css'

type AuthMode = 'loginEntry' | 'signup'

const DOCS_URL = 'https://papers.ssrn.com/sol3/papers.cfm?abstract_id=7780578'
const DEVELOPER_DOCS_URL = 'https://docs.mozpaga.xyz'

const TEAR_FOOTER_LINKS = [
  {
    href: 'https://wa.me/27823306256',
    label: 'WhatsApp PAGA',
    icon: 'whatsapp' as const,
  },
  {
    href: 'https://t.me/ygorOF',
    label: 'Telegram PAGA',
    icon: 'telegram' as const,
  },
  {
    href: 'https://github.com/yomarfrancisco/mozpaga',
    label: 'PAGA on GitHub',
    icon: 'github' as const,
  },
  {
    href: 'mailto:info@mozpaga.xyz',
    label: 'Email PAGA',
    icon: 'email' as const,
  },
  {
    href: DEVELOPER_DOCS_URL,
    label: 'Developer docs',
    icon: 'docs' as const,
  },
] as const

const SIGNUP_STILL = videoTileStill('signup')

/** Video stills for the two-tile signup design */
const SIGNUP_SIDE_STILLS = {
  settle: {
    phone: {
      video: '/assets/tsdeck/videos/tile-money-tall.mp4',
      poster: '/assets/tsdeck/videos/tile-money-tall-poster.jpg',
      tone: '#1c1a17',
      blur: '',
    },
    desktop: {
      video: '/assets/tsdeck/videos/tile-money-tall.mp4',
      poster: '/assets/tsdeck/videos/tile-money-tall-poster.jpg',
      tone: '#1c1a17',
      blur: '',
    },
  },
  supply: {
    phone: {
      video: '/assets/tsdeck/videos/tile-skyline-tall.mp4',
      poster: '/assets/tsdeck/videos/tile-skyline-tall-poster.jpg',
      tone: '#1c1a17',
      blur: '',
    },
    desktop: {
      video: '/assets/tsdeck/videos/tile-skyline-tall.mp4',
      poster: '/assets/tsdeck/videos/tile-skyline-tall-poster.jpg',
      tone: '#1c1a17',
      blur: '',
    },
  },
} as const

/**
 * One shared still for phone + OTP snap: blur + poster, then video.
 * Playback is owned by the desk motion director — no play() retry timers.
 */
function SignupTileVideo({
  rootRef,
}: {
  rootRef: { current: HTMLElement | null }
}) {
  const online = useConnectivityStore((s) => s.online)
  const wantVideo = useAllowDeskMotionVideo(online)
  const desktopTile = useVideoTileDesktop()
  const [posterReady, setPosterReady] = useState(false)
  const videoSrc =
    desktopTile === true ? SIGNUP_STILL.desktop.video : SIGNUP_STILL.phone.video
  const enabled = wantVideo && posterReady && desktopTile !== null
  const { videoRef, hasFrames } = useDeskMotionVideo({
    src: videoSrc,
    enabled,
    rootRef,
  })

  return (
    <VideoTileMedia
      still={SIGNUP_STILL}
      videoRef={videoRef}
      showVideo={enabled}
      videoVisible={hasFrames}
      onPosterReady={() => setPosterReady(true)}
    />
  )
}

/**
 * Video for the code step in two-tile design - shows the video of the side that was open.
 */
function SignupSideVideo({
  side,
  rootRef,
}: {
  side: SignupSide
  rootRef: { current: HTMLElement | null }
}) {
  const online = useConnectivityStore((s) => s.online)
  const wantVideo = useAllowDeskMotionVideo(online)
  const desktopTile = useVideoTileDesktop()
  const [posterReady, setPosterReady] = useState(false)
  const still = SIGNUP_SIDE_STILLS[side]
  const videoSrc = desktopTile === true ? still.desktop.video : still.phone.video
  const enabled = wantVideo && posterReady && desktopTile !== null
  const { videoRef, hasFrames } = useDeskMotionVideo({
    src: videoSrc,
    enabled,
    rootRef,
  })

  return (
    <VideoTileMedia
      still={still}
      videoRef={videoRef}
      showVideo={enabled}
      videoVisible={hasFrames}
      onPosterReady={() => setPosterReady(true)}
    />
  )
}

function LandingPhoneFlag({
  iso2,
  src,
  alt = '',
}: {
  iso2: string
  src: string
  alt?: string
}) {
  return (
    <span className={styles.landingPhoneFlagWrap}>
      {iso2 === 'MZ' ? (
        <MozambiqueFlag className={styles.landingPhoneFlag} />
      ) : iso2 === 'ZA' ? (
        <SouthAfricaFlag className={styles.landingPhoneFlag} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          width={28}
          height={28}
          className={styles.landingPhoneFlag}
          draggable={false}
        />
      )}
    </span>
  )
}

function WhatsAppLineIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 3.2c-4.8 0-8.7 3.9-8.7 8.7 0 1.5.4 3 1.1 4.3L3 21l4.9-1.3c1.3.7 2.7 1.1 4.1 1.1 4.8 0 8.7-3.9 8.7-8.7S16.8 3.2 12 3.2Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M9.2 8.8c.2-.4.4-.4.7-.4h.6c.2 0 .4 0 .5.4l.7 1.7c.1.2 0 .5-.2.6l-.5.5c-.1.1-.1.3 0 .5.4.7 1.1 1.4 1.9 1.9.2.1.4.1.5 0l.5-.5c.2-.2.4-.3.6-.2l1.7.7c.3.1.4.3.4.5v.6c0 .3 0 .5-.4.7-.4.2-1.1.4-1.8.2-1.8-.4-3.5-1.5-4.8-2.9-1.3-1.3-2.3-3-2.6-4.8-.1-.7.1-1.4.3-1.8Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function TelegramLineIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M20.5 4.4 3.9 10.8c-1.1.4-1.1 1.1-.2 1.4l4.2 1.3 1.6 5c.2.6.1.8.8.8.5 0 .7-.2 1-.5l2.4-2.3 4.5 3.3c.8.5 1.4.2 1.6-.8L21.8 5.7c.3-1.2-.5-1.7-1.3-1.3Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="m9.9 13.4 7.6-6.8"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

export default function AuthEntrySheet() {
  const {
    authEntryOpen,
    closeAuthEntry,
    dismissAuth,
    openAuthPassword,
    setAuthIdentifier,
    setPhoneSignupPhone,
    setPhoneConfirmationResult,
    setPhoneResolutionMetadata,
    authDismissMotion,
    authSheetCloseHeld,
  } = useAuthStore()
  const { signInWithGoogle } = useFirebaseAuth()
  const pathname = usePathname()
  const landing2 = pathname === '/' || pathname === '/landing2'
  const sidedSignup = landing2 || SIGNUP_DESIGN === 'two-tile'
  const { pushNotification } = useNotificationStore()
  const phoneSignals = usePhoneSignals()
  const [identifier, setIdentifier] = useState('')
  const [authMode, setAuthMode] = useState<AuthMode>('signup')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [phoneCountry, setPhoneCountry] = useState<LandingPhoneCountry>('MZ')
  const [countrySheetOpen, setCountrySheetOpen] = useState(false)
  const [desktopCountryMenu, setDesktopCountryMenu] = useState(false)
  const [countryMenuMaxHeight, setCountryMenuMaxHeight] = useState(280)
  const [countryQuery, setCountryQuery] = useState('')
  const [countryTouched, setCountryTouched] = useState(false)
  const [isResolving, setIsResolving] = useState(false)
  const [signupStep, setSignupStep] = useState<'phone' | 'code'>('phone')
  const [keypadReady, setKeypadReady] = useState(false)
  const [sheetAlive, setSheetAlive] = useState(false)
  const [signupSide, setSignupSide] = useState<SignupSide>('settle')
  const phoneInputRef = useRef<HTMLInputElement>(null)
  const phoneAnchorRef = useRef<HTMLDivElement>(null)
  const countryMenuRef = useRef<HTMLDivElement>(null)
  const signupStageRef = useRef<HTMLDivElement>(null)
  const deskSignupRef = useRef<HTMLDivElement>(null)
  const otpRequestGen = useRef(0)
  const keypadTimerRef = useRef<number | null>(null)
  const authOpenerRef = useRef<HTMLElement | null>(null)

  const clearKeypadTimer = () => {
    if (keypadTimerRef.current != null) {
      window.clearTimeout(keypadTimerRef.current)
      keypadTimerRef.current = null
    }
  }

  const armKeypadAfterSnap = () => {
    clearKeypadTimer()
    setKeypadReady(false)
    keypadTimerRef.current = window.setTimeout(() => {
      setKeypadReady(true)
      keypadTimerRef.current = null
    }, deskSnapMs())
  }

  // Throttle: max 3 OTP attempts per 60 seconds
  const [otpAttempts, setOtpAttempts] = useState<number[]>([])
  const landingPhone = LANDING_PHONE_COUNTRIES[phoneCountry]
  const canSendLandingOtp =
    phoneNumber.length >= landingPhone.minDigits && !isResolving

  const applyPhoneCountry = (iso2: LandingPhoneCountry, national = '') => {
    setPhoneCountry(iso2)
    setCountryTouched(true)
    storeLandingPhoneCountry(iso2)
    setPhoneNumber(normalizeLandingNational(iso2, national))
  }

  const buildLandingE164 = () => {
    const national = normalizeLandingNational(phoneCountry, phoneNumber)
    return `${landingPhone.dial}${national}`
  }

  const handleLandingPhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSendLandingOtp) return

    const now = Date.now()
    const recentAttempts = otpAttempts.filter((timestamp) => now - timestamp < 60000)
    if (recentAttempts.length >= 3) {
      pushNotification({
        kind: 'payment_failed',
        title: 'Too many attempts',
        body: 'Please try again in a minute',
        actor: { type: 'system' },
      })
      return
    }

    const e164 = buildLandingE164()
    setIsResolving(true)
    setPhoneSignupPhone(e164)
    setPhoneConfirmationResult(null)
    if (phoneSignals || landing2) {
      setPhoneResolutionMetadata({
        phoneRaw: `${landingPhone.dial} ${phoneNumber}`,
        phoneE164: e164,
        phoneCountry: phoneCountry,
        phoneCountryConfidence: 1,
        phoneCountryCandidates: [
          { iso2: phoneCountry, score: 1, reasons: ['landing_country_picker'] },
        ],
        signupTimezone: phoneSignals?.timezone || null,
        signupLocale: phoneSignals?.locale || null,
        geoAtSignup: phoneSignals?.geo || null,
        signupSide: sidedSignup ? signupSide : undefined,
        signupEntry: pathname === '/landing2' ? 'landing2' : undefined,
        landing2Version: landing2 ? 3 : undefined,
      })
    }

    const requestId = ++otpRequestGen.current
    setCountrySheetOpen(false)
    phoneInputRef.current?.blur()
    setSignupStep('code')
    armKeypadAfterSnap()

    // Set home side on submit (ensures it's set even if user never switched tiles)
    if (sidedSignup) {
      useDeskChromeStore.getState().setHomeSide(signupSide === 'settle' ? 'send' : 'fund')
    }

    try {
      await twilioSendOtp(e164)
      if (otpRequestGen.current !== requestId) return
      setOtpAttempts([...recentAttempts, now])
      setIsResolving(false)
    } catch (error: unknown) {
      if (otpRequestGen.current !== requestId) return
      setIsResolving(false)
      setOtpAttempts([...recentAttempts, now])
      setKeypadReady(false)
      clearKeypadTimer()
      setSignupStep('phone')
      pushNotification({
        kind: 'payment_failed',
        title: 'Failed to send SMS',
        body: mapTwilioCallableError(error),
        actor: { type: 'system' },
      })
      window.setTimeout(() => phoneInputRef.current?.focus(), deskSnapMs())
    }
  }

  useLayoutEffect(() => {
    if (authEntryOpen) setSheetAlive(true)
  }, [authEntryOpen])

  useLayoutEffect(() => {
    if (!authEntryOpen) return
    const active = document.activeElement
    authOpenerRef.current = active instanceof HTMLElement ? active : null
  }, [authEntryOpen])

  // Reset mode when sheet opens — keep remembered / region country.
  useEffect(() => {
    if (authEntryOpen) {
      const { authView } = useAuthStore.getState()
      setAuthMode(authView === 'whatsapp-signin' ? 'loginEntry' : 'signup')
      setIdentifier('')
      setPhoneNumber('')
      setCountryTouched(false)
      setPhoneCountry(resolveDefaultLandingPhoneCountry(phoneSignals?.ipCountry))
      setCountrySheetOpen(false)
      setCountryQuery('')
      setIsResolving(false)
      setSignupStep('phone')
      setKeypadReady(false)
      clearKeypadTimer()
      otpRequestGen.current += 1
      // Set initial side based on IP country (Settle for MZ, Supply for others)
      setSignupSide(resolveInitialSignupSide(phoneSignals?.ipCountry))
    }
    // ipCountry is applied by the effect below if it arrives after open.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only reset when the sheet opens
  }, [authEntryOpen])

  useEffect(() => () => clearKeypadTimer(), [])

  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_LAYOUT_MQ)
    const sync = () => setDesktopCountryMenu(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  // Desktop dialog: focus the dialog, not the phone field, so saved-number
  // autofill stays closed until the user clicks or tabs into the field.
  useLayoutEffect(() => {
    if (!authEntryOpen || !sheetAlive || authMode !== 'signup') return
    if (!window.matchMedia(DESKTOP_LAYOUT_MQ).matches) return
    const dialog = deskSignupRef.current?.closest('[role="dialog"]') as HTMLElement | null
    if (!dialog) return
    dialog.tabIndex = -1
    dialog.focus({ preventScroll: true })
  }, [authEntryOpen, sheetAlive, authMode])

  useEffect(() => {
    if (!authEntryOpen || authMode !== 'signup' || signupStep !== 'phone') return
    if (!window.matchMedia(DESKTOP_LAYOUT_MQ).matches) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) {
        return
      }
      const dialog = deskSignupRef.current?.closest('[role="dialog"]')
      if (!dialog || document.activeElement !== dialog) return
      event.preventDefault()
      phoneInputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [authEntryOpen, authMode, signupStep])

  // Desktop pop-up: keep keyboard focus inside, and leave the signed-out home inert.
  useEffect(() => {
    if (!authEntryOpen) return
    if (!window.matchMedia(DESKTOP_LAYOUT_MQ).matches) return

    const home = document.querySelector('.overlay-glass--home')
    const bar = document.querySelector('.bottom-menu')
    home?.setAttribute('inert', '')
    bar?.setAttribute('inert', '')

    const sheet = () => document.querySelector<HTMLElement>('.as-sheet.handAuthSheetDesk')
    const focusables = () => {
      const root = sheet()
      if (!root) return []
      return Array.from(root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((el) => el.offsetParent !== null || el === document.activeElement)
    }

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const items = focusables()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      const dialog = deskSignupRef.current?.closest('[role="dialog"]')
      if (active === dialog) return
      if (event.shiftKey && (active === first || !sheet()?.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !sheet()?.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)

    return () => {
      window.removeEventListener('keydown', onKey)
      home?.removeAttribute('inert')
      bar?.removeAttribute('inert')
    }
  }, [authEntryOpen])

  useEffect(() => {
    if (phoneCountry === 'MZ' || phoneCountry === 'ZA') return
    const href = LANDING_PHONE_COUNTRIES[phoneCountry]?.flag
    if (!href || typeof document === 'undefined') return
    if (document.querySelector(`link[rel="preload"][href="${href}"]`)) return
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'image'
    link.href = href
    document.head.appendChild(link)
  }, [phoneCountry])

  // IP country often arrives after first paint — apply it unless they already chose or typed.
  useEffect(() => {
    if (!authEntryOpen || countryTouched || phoneNumber) return
    const iso2 = phoneSignals?.ipCountry
    if (!iso2 || !isLandingPhoneCountry(iso2)) return
    if (iso2.toUpperCase() === phoneCountry) return
    setPhoneCountry(iso2.toUpperCase())
  }, [authEntryOpen, countryTouched, phoneNumber, phoneSignals?.ipCountry, phoneCountry])

  const openCountrySheet = () => {
    setCountrySheetOpen(true)
  }

  const closeCountrySheet = () => {
    setCountrySheetOpen(false)
    setCountryQuery('')
  }

  useEffect(() => {
    if (!countrySheetOpen || !desktopCountryMenu) return
    const onPointerDown = (event: PointerEvent) => {
      const anchor = phoneAnchorRef.current
      const menu = countryMenuRef.current
      if (!(event.target instanceof Node)) return
      if (anchor?.contains(event.target) || menu?.contains(event.target)) return
      closeCountrySheet()
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [countrySheetOpen, desktopCountryMenu])

  useLayoutEffect(() => {
    if (!countrySheetOpen || !desktopCountryMenu) return
    const fit = () => {
      const anchor = phoneAnchorRef.current
      const shell = deskSignupRef.current
      if (!anchor || !shell) return
      const field = anchor.getBoundingClientRect()
      const box = shell.getBoundingClientRect()
      // Keep the list inside the pop-up. It may cover the footer.
      const available = Math.floor(box.bottom - field.bottom - 16)
      setCountryMenuMaxHeight(Math.max(160, Math.min(280, available)))
    }
    fit()
    window.addEventListener('resize', fit)
    window.addEventListener('scroll', fit, true)
    return () => {
      window.removeEventListener('resize', fit)
      window.removeEventListener('scroll', fit, true)
    }
  }, [countrySheetOpen, desktopCountryMenu])

  const handleSelectCountry = (iso2: LandingPhoneCountry) => {
    applyPhoneCountry(iso2, '')
    setCountrySheetOpen(false)
    setTimeout(() => phoneInputRef.current?.focus(), 0)
  }

  const handlePhoneDigitsChange = (raw: string) => {
    const pasted = parseLandingPhonePaste(raw)
    if (pasted && (raw.includes('+') || raw.replace(/\D/g, '').length > landingPhone.maxDigits)) {
      applyPhoneCountry(pasted.iso2, pasted.national)
      return
    }
    setPhoneNumber(normalizeLandingNational(phoneCountry, raw))
  }

  const handlePhonePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text')
    const pasted = parseLandingPhonePaste(text)
    if (!pasted) return
    e.preventDefault()
    applyPhoneCountry(pasted.iso2, pasted.national)
  }

  const handleChangeNumber = () => {
    otpRequestGen.current += 1
    setIsResolving(false)
    setKeypadReady(false)
    clearKeypadTimer()
    setSignupStep('phone')
    window.setTimeout(() => phoneInputRef.current?.focus(), deskSnapMs())
  }

  const handleResendCode = async () => {
    const now = Date.now()
    const recentAttempts = otpAttempts.filter((timestamp) => now - timestamp < 60000)
    if (recentAttempts.length >= 3) {
      pushNotification({
        kind: 'payment_failed',
        title: 'Too many attempts',
        body: 'Please try again in a minute',
        actor: { type: 'system' },
      })
      throw new Error('Too many attempts')
    }
    const e164 = buildLandingE164()
    await twilioSendOtp(e164)
    setOtpAttempts([...recentAttempts, now])
  }

  const handleSheetClose = () => {
    if (authSheetCloseHeld) return
    if (useHomeArrivalStore.getState().phase === 'cover') return
    if (countrySheetOpen) {
      closeCountrySheet()
      return
    }
    dismissAuth()
  }

  const handleSheetExited = () => {
    setSheetAlive(false)
    const motion = useAuthStore.getState().authDismissMotion
    useAuthStore.getState().setAuthDismissMotion('default')
    const arrival = useHomeArrivalStore.getState()
    const desktop = window.matchMedia(DESKTOP_LAYOUT_MQ).matches
    if (motion === 'done' && (desktop || arrival.source === 'signup')) {
      arrival.beginSignupDesktopArrive()
      return
    }
    if (motion === 'done' && arrival.phase === 'cover') {
      arrival.beginPulse()
    }
    if (motion !== 'done') {
      const opener = authOpenerRef.current
      authOpenerRef.current = null
      if (opener && document.contains(opener)) opener.focus()
    }
  }

  const isDisabled = identifier.trim().length === 0

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (isDisabled) return

    setAuthIdentifier(identifier.trim())
    closeAuthEntry()
    setTimeout(() => {
      openAuthPassword()
    }, 220)
  }

  const handleGoogleClick = () => {
    signInWithGoogle()
  }

  if (!authEntryOpen && !sheetAlive) return null

  const headlineId = 'auth-entry-headline'
  const q = countryQuery.trim().toLowerCase()
  const matchesQuery = (iso2: LandingPhoneCountry) => {
    if (!q) return true
    const meta = LANDING_PHONE_COUNTRIES[iso2]
    return (
      meta.label.toLowerCase().includes(q) ||
      meta.dial.includes(q.replace(/\s/g, '')) ||
      iso2.toLowerCase().includes(q)
    )
  }
  const restCountries = LANDING_PHONE_ORDER.filter(
    (iso2) => !LANDING_PHONE_CORRIDOR.includes(iso2) && matchesQuery(iso2)
  )
  const corridorCountries = LANDING_PHONE_CORRIDOR.filter(matchesQuery)

  const renderCountryRow = (iso2: LandingPhoneCountry) => {
    const meta = LANDING_PHONE_COUNTRIES[iso2]
    const selected = iso2 === phoneCountry
    return (
      <button
        key={iso2}
        type="button"
        className={clsx(styles.countryRow, selected && styles.countryRowSelected)}
        onClick={() => handleSelectCountry(iso2)}
        aria-pressed={selected}
      >
        <Image
          src={meta.flag}
          alt=""
          width={28}
          height={28}
          sizes="28px"
          quality={92}
          className={styles.countryRowFlag}
        />
        <span className={styles.countryRowName}>{meta.label}</span>
        <span className={styles.countryRowDial}>{meta.dial}</span>
        {selected ? (
          <Check className={styles.countryRowCheck} strokeWidth={2.6} aria-hidden />
        ) : (
          <span className={styles.countryRowCheckSpacer} aria-hidden />
        )}
      </button>
    )
  }

  const phoneField = (
    <div className={styles.landingPhoneAnchor} ref={phoneAnchorRef}>
      <form className={styles.landingPhoneField} onSubmit={handleLandingPhoneSubmit}>
        <button
          type="button"
          className={styles.landingPhonePrefix}
          onClick={openCountrySheet}
          aria-label={`Country ${landingPhone.label}. Choose your country`}
          aria-haspopup="dialog"
          aria-expanded={countrySheetOpen}
        >
          <LandingPhoneFlag iso2={phoneCountry} src={landingPhone.flag} />
          <span className={styles.landingPhoneCode}>{landingPhone.dial}</span>
          <ChevronDown
            className={styles.landingPhoneChevron}
            strokeWidth={2.4}
            aria-hidden
          />
        </button>
        <span className={styles.landingPhoneDivider} aria-hidden />
        <input
          ref={phoneInputRef}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          name="phoneNational"
          className={clsx(
            styles.landingPhoneInput,
            phoneCountry === 'US' && styles.landingPhoneInputWide
          )}
          value={formatLandingNationalDigits(phoneCountry, phoneNumber)}
          onChange={(e) => handlePhoneDigitsChange(e.target.value)}
          onPaste={handlePhonePaste}
          placeholder={landingPhone.placeholder}
          aria-label={`${landingPhone.label} mobile number`}
        />
        {phoneNumber.length >= landingPhone.minDigits && (
          <button
            type="submit"
            className={styles.landingPhoneSubmit}
            aria-label={isResolving ? 'Sending code' : 'Continue'}
            disabled={!canSendLandingOtp}
            aria-busy={isResolving}
          >
            <ArrowUp className={styles.landingPhoneSubmitIcon} />
          </button>
        )}
      </form>
      {desktopCountryMenu && countrySheetOpen
        ? (
        <div
          ref={countryMenuRef}
          className={styles.countryMenu}
          role="dialog"
          aria-modal="true"
          aria-labelledby="choose-country-title"
          style={{
            maxHeight: countryMenuMaxHeight,
          }}
        >
          <h2 id="choose-country-title" className={styles.countrySheetTitle}>
            Choose your country
          </h2>
          <input
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={countryQuery}
            onChange={(e) => setCountryQuery(e.target.value)}
            placeholder="Search countries"
            className={styles.countrySearch}
            aria-label="Search countries"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <div className={styles.countryList}>
            {corridorCountries.map(renderCountryRow)}
            {corridorCountries.length > 0 && restCountries.length > 0 ? (
              <div className={styles.countryListDivider} role="separator" />
            ) : null}
            {restCountries.map(renderCountryRow)}
          </div>
        </div>
      ) : null}
    </div>
  )

  const countryPicker = countrySheetOpen && !desktopCountryMenu ? (
    <div
      className={styles.countrySheetScrim}
      role="presentation"
      onClick={closeCountrySheet}
    >
      <div
        className={styles.countrySheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby="choose-country-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className={styles.countrySheetGrab} aria-hidden>
          <span className={styles.countrySheetGrabBar} />
        </div>
        <h2 id="choose-country-title" className={styles.countrySheetTitle}>
          Choose your country
        </h2>
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={countryQuery}
          onChange={(e) => setCountryQuery(e.target.value)}
          placeholder="Search countries"
          className={styles.countrySearch}
          aria-label="Search countries"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
        />
        <div className={styles.countryList}>
          {corridorCountries.map(renderCountryRow)}
          {corridorCountries.length > 0 && restCountries.length > 0 ? (
            <div className={styles.countryListDivider} role="separator" />
          ) : null}
          {restCountries.map(renderCountryRow)}
        </div>
      </div>
    </div>
  ) : null

  return (
    <ActionSheet
      open={authEntryOpen}
      onClose={handleSheetClose}
      onExited={handleSheetExited}
      closeMotion={authDismissMotion}
      title=""
      size="tall"
      className={clsx('handAuthSheet', authMode === 'signup' && 'handAuthSheetDesk')}
      ariaLabelledBy={
        authMode === 'signup'
          ? signupStep === 'code'
            ? 'signup-otp-headline'
            : headlineId
          : undefined
      }
    >
      {authMode === 'signup' ? (
        <div
          ref={deskSignupRef}
          className={clsx(
            styles.deskSignup,
            landing2 && signupStep === 'phone' && styles.deskSignupPhoneFill,
            desktopCountryMenu && countrySheetOpen && styles.deskSignupCountryOpen
          )}
        >
          {landing2 && signupStep === 'phone' ? (
            <Landing2Signup
              side={signupSide}
              onSideChange={(side) => {
                setSignupSide(side)
                useDeskChromeStore.getState().setHomeSide(side === 'settle' ? 'send' : 'fund')
              }}
              phoneCountryFlag={
                <LandingPhoneFlag iso2={phoneCountry} src={landingPhone.flag} />
              }
              phoneCountryDial={landingPhone.dial}
              phoneCountryLabel={landingPhone.label}
              phoneNumber={phoneNumber}
              phoneNumberFormatted={formatLandingNationalDigits(phoneCountry, phoneNumber)}
              phonePlaceholder={landingPhone.placeholder}
              phoneInputWide={phoneCountry === 'US'}
              onPhoneChange={handlePhoneDigitsChange}
              onPhonePaste={handlePhonePaste}
              onPhoneSubmit={handleLandingPhoneSubmit}
              onCountryClick={openCountrySheet}
              countryOpen={countrySheetOpen}
              countryMenu={
                desktopCountryMenu && countrySheetOpen ? (
                  <div
                    ref={countryMenuRef}
                    className={styles.countryMenu}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="choose-country-title"
                    style={{
                      maxHeight: countryMenuMaxHeight,
                    }}
                  >
                    <h2 id="choose-country-title" className={styles.countrySheetTitle}>
                      Choose your country
                    </h2>
                    <input
                      type="text"
                      inputMode="search"
                      enterKeyHint="search"
                      value={countryQuery}
                      onChange={(e) => setCountryQuery(e.target.value)}
                      placeholder="Search countries"
                      className={styles.countrySearch}
                      aria-label="Search countries"
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                    <div className={styles.countryList}>
                      {corridorCountries.map(renderCountryRow)}
                      {corridorCountries.length > 0 && restCountries.length > 0 ? (
                        <div className={styles.countryListDivider} role="separator" />
                      ) : null}
                      {restCountries.map(renderCountryRow)}
                    </div>
                  </div>
                ) : null
              }
              showSubmit={phoneNumber.length >= landingPhone.minDigits}
              canSubmit={canSendLandingOtp}
              isSubmitting={isResolving}
              phoneInputRef={phoneInputRef}
              headlineId={headlineId}
              switchedOffStrip={pathname === '/landing2'}
            />
          ) : landing2 && signupStep === 'code' ? (
            <div className={styles.signupStage} ref={signupStageRef}>
              <div className={styles.signupStageMedia} aria-hidden>
                <SignupSideVideo side={signupSide} rootRef={signupStageRef} />
                <div className={styles.signupTint} aria-hidden />
              </div>
              <div className={clsx(styles.signupSnapTile, styles.signupSnapTilePhone)}>
                <div className={clsx(styles.signupSnapContent, styles.signupTileContent)}>
                  <SignupCodeStep
                    active={true}
                    keypadReady={keypadReady}
                    phoneDisplay={`${landingPhone.dial} ${formatLandingNationalDigits(phoneCountry, phoneNumber).trim()}`}
                    phoneE164={buildLandingE164()}
                    onChangeNumber={handleChangeNumber}
                    onResend={handleResendCode}
                  />
                </div>
              </div>
            </div>
          ) : SIGNUP_DESIGN === 'two-tile' && signupStep === 'phone' ? (
            <SignupTiles
              initialSide={signupSide}
              phoneCountryFlag={
                <LandingPhoneFlag iso2={phoneCountry} src={landingPhone.flag} />
              }
              phoneCountryDial={landingPhone.dial}
              phoneNumber={phoneNumber}
              phoneNumberFormatted={formatLandingNationalDigits(phoneCountry, phoneNumber)}
              phonePlaceholder={landingPhone.placeholder}
              onPhoneChange={handlePhoneDigitsChange}
              onPhonePaste={handlePhonePaste}
              onPhoneSubmit={handleLandingPhoneSubmit}
              onCountryClick={openCountrySheet}
              canSubmit={canSendLandingOtp}
              isSubmitting={isResolving}
              phoneSubmitted={false}
              onSideChange={(side) => {
                setSignupSide(side)
                // Set home side for post-signup navigation (settle → send/desk, supply → fund/earn)
                useDeskChromeStore.getState().setHomeSide(side === 'settle' ? 'send' : 'fund')
              }}
              phoneInputRef={phoneInputRef}
            />
          ) : SIGNUP_DESIGN === 'two-tile' && signupStep === 'code' ? (
            <div className={styles.signupStage} ref={signupStageRef}>
              <div className={styles.signupStageMedia} aria-hidden>
                <SignupSideVideo side={signupSide} rootRef={signupStageRef} />
                <div className={styles.signupTint} aria-hidden />
              </div>
              <div className={clsx(styles.signupSnapTile, styles.signupSnapTilePhone)}>
                <div className={clsx(styles.signupSnapContent, styles.signupTileContent)}>
                  <SignupCodeStep
                    active={true}
                    keypadReady={keypadReady}
                    phoneDisplay={`${landingPhone.dial} ${formatLandingNationalDigits(phoneCountry, phoneNumber).trim()}`}
                    phoneE164={buildLandingE164()}
                    onChangeNumber={handleChangeNumber}
                    onResend={handleResendCode}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className={styles.signupStage} ref={signupStageRef}>
              <div className={styles.signupStageMedia} aria-hidden>
                <SignupTileVideo rootRef={signupStageRef} />
                <div className={styles.signupTint} aria-hidden />
              </div>
              <div
                className={clsx(
                  styles.signupSnapTile,
                  styles.signupSnapTilePhone,
                  signupStep === 'code' && styles.signupSnapTileUp
                )}
                aria-hidden={signupStep !== 'phone'}
              >
                <div className={clsx(styles.signupSnapContent, styles.signupTileContent)}>
                  <h1 id={headlineId} className={styles.landingHeadline}>
                    {landingPhone.headlineIn} in.
                    <br />
                    {landingPhone.headlineOut ?? 'Dollars'} out.
                  </h1>
                  <LandingSignupCopy />
                  {phoneField}
                </div>
              </div>
              <div
                className={clsx(
                  styles.signupSnapTile,
                  styles.signupSnapTileCode,
                  signupStep !== 'code' && styles.signupSnapTileDown
                )}
                aria-hidden={signupStep !== 'code'}
              >
                <div className={clsx(styles.signupSnapContent, styles.signupTileContent)}>
                  <SignupCodeStep
                    active={signupStep === 'code'}
                    keypadReady={keypadReady}
                    phoneDisplay={`${landingPhone.dial} ${formatLandingNationalDigits(phoneCountry, phoneNumber).trim()}`}
                    phoneE164={buildLandingE164()}
                    onChangeNumber={handleChangeNumber}
                    onResend={handleResendCode}
                  />
                </div>
              </div>
            </div>
          )}
          <div className={styles.landingTearFooter}>
            <p className={clsx(styles.landingTerms, styles.landingTearFooterCopy)}>
              Licensed Financial Services Provider (FSP{'\u00A0'}52815).{' '}
              <a
                href={DOCS_URL}
                className={styles.landingTearFooterDocs}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className={styles.landingTearFooterDocsText}>Read the paper</span>
                {'\u00A0'}
                <span className={styles.landingTearFooterDocsArrow} aria-hidden>
                  ↗
                </span>
              </a>
            </p>
            <div className={styles.landingTearFooterIcons}>
              {TEAR_FOOTER_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className={styles.landingTearFooterIcon}
                  target={item.icon === 'email' ? undefined : '_blank'}
                  rel={item.icon === 'email' ? undefined : 'noopener noreferrer'}
                  aria-label={item.label}
                >
                  {item.icon === 'whatsapp' ? (
                    <WhatsAppLineIcon />
                  ) : item.icon === 'telegram' ? (
                    <TelegramLineIcon />
                  ) : item.icon === 'github' ? (
                    <Github size={20} strokeWidth={1.7} aria-hidden />
                  ) : item.icon === 'email' ? (
                    <Mail size={20} strokeWidth={1.7} aria-hidden />
                  ) : (
                    <BookOpen size={20} strokeWidth={1.7} aria-hidden />
                  )}
                </a>
              ))}
            </div>
          </div>
          {signupStep === 'phone' ? countryPicker : null}
        </div>
      ) : (
        <div className={styles.handAuthWrapper}>
          <div className={styles.handAuthRoot}>
            <Image
              src="/assets/sign up_first contact091120264.png"
              alt=""
              fill
              quality={92}
              sizes="100vw"
              style={{ objectFit: 'cover', objectPosition: 'center 50%' }}
            />
          </div>
          <div className={clsx(styles.content, styles.authEntryContent)}>
            <form className={clsx(styles.form, styles.authEntryForm)} onSubmit={handleSubmit}>
              <button
                type="button"
                className={styles.authEntrySocialButton}
                onClick={handleGoogleClick}
              >
                <Image
                  src="/assets/Group.svg"
                  alt=""
                  width={20}
                  height={20}
                  sizes="20px"
                  quality={92}
                  className={styles.authEntrySocialIcon}
                />
                <span className={styles.authEntrySocialText}>Sign in with Google</span>
              </button>

              <div className={styles.authEntryDivider}>
                <div className={styles.authEntryDividerLine} />
                <span className={styles.authEntryDividerText}>or</span>
                <div className={styles.authEntryDividerLine} />
              </div>

              <div className={styles.inputShellPill}>
                <input
                  type="text"
                  className={styles.inputPill}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isDisabled) {
                      e.preventDefault()
                      handleSubmit(e)
                    }
                  }}
                  placeholder="Username or phone number"
                />
                {identifier.trim().length > 0 && (
                  <button
                    type="button"
                    className={styles.submitButton}
                    onClick={(e) => {
                      e.preventDefault()
                      handleSubmit(e)
                    }}
                    aria-label="Submit"
                  >
                    <ArrowUp className={styles.submitButtonIcon} />
                  </button>
                )}
              </div>

              <p className={styles.switchAuthText}>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  className={styles.switchAuthLink}
                  onClick={() => setAuthMode('signup')}
                >
                  Sign up
                </button>
              </p>
            </form>
          </div>
        </div>
      )}
    </ActionSheet>
  )
}
