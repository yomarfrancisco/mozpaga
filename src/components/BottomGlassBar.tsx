'use client'

import type { CSSProperties } from 'react'
import { useRef } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import clsx from 'clsx'
import { DeskMark } from '@/components/icons/DeskMark'
import { EarnModeMark, earnHomeMarkWidth } from '@/components/icons/EarnModeMark'
import { useAiFabHighlightStore } from '@/state/aiFabHighlight'
import { useAuthStore } from '@/store/auth'
import { FAB_SAFE_AVATAR, resolveFabAvatarUrl } from '@/lib/avatarAssets'
import { prefetchAuthImages } from '@/lib/prefetchAuthImages'
import { useNotificationsStore } from '@/state/notifications'
import { useDeskChromeStore } from '@/store/deskChrome'
import { useHomeArrivalStore } from '@/store/homeArrival'
import { useDeskMarkHomeMotion } from '@/hooks/useDeskMarkHomeMotion'
import { useDesktopLayout } from '@/lib/desk/useDesktopLayout'
import {
  BINANCE_HEADER_TRIAL_ACTIVE,
  getBinanceHeaderTrialChrome,
  isBinanceHeaderTrialActive,
} from '@/lib/trial/binanceHeaderTrial'
import '@/styles/bottom-glass.css'
import '@/styles/home-card-sides.css'

/** Signed-in home FAB: wait this long to distinguish single open vs double side-toggle. */
const FAB_DOUBLE_TAP_MS = 280

interface BottomGlassBarProps {
  currentPath?: string
  /** Optional override. Default: open the routing desk. */
  onDollarClick?: () => void
  onRequestAgent?: () => void // Deprecated: no longer used, kept for backward compatibility
  conversionDestination?: 'ZAR' | 'MZN'
}

export default function BottomGlassBar({ currentPath = '/', onDollarClick }: BottomGlassBarProps) {
  const router = useRouter()
  const isHome = currentPath === '/'
  const isDesktopLayout = useDesktopLayout()
  const { isAuthed, authReady, requireAuth } = useAuthStore()
  const arrivalPhase = useHomeArrivalStore((s) => s.phase)
  const arrivalSource = useHomeArrivalStore((s) => s.source)
  const openNotifications = useNotificationsStore((state) => state.openNotifications)
  const isNotificationsOpen = useNotificationsStore((state) => state.isNotificationsOpen)
  const deskMode = useDeskChromeStore((s) => s.mode)
  const homeSide = useDeskChromeStore((s) => s.homeSide)
  const homeSideMotion = useDeskChromeStore((s) => s.homeSideMotion)
  const setHomeSide = useDeskChromeStore((s) => s.setHomeSide)
  const homeSideProgress = useDeskChromeStore((s) => s.homeSideProgress)
  const isEarnFab = deskMode === 'earn' || homeSideProgress >= 0.5
  const isHighlighted = useAiFabHighlightStore((state) => state.isHighlighted)
  const lastAvatar = useAiFabHighlightStore((state) => state.lastAvatar)
  const lampOpacity = 1 - homeSideProgress
  const ghostOpacity = homeSideProgress
  const trialChrome =
    isBinanceHeaderTrialActive(BINANCE_HEADER_TRIAL_ACTIVE) && isEarnFab
      ? getBinanceHeaderTrialChrome()
      : null
  const earnMarkWidth = isBinanceHeaderTrialActive(BINANCE_HEADER_TRIAL_ACTIVE)
    ? earnHomeMarkWidth()
    : 34
  const deskMarkMotion = useDeskMarkHomeMotion()
  const lastFabTapAtRef = useRef(0)
  const fabSingleTapTimerRef = useRef<number | null>(null)

  const openRoutingDesk = () => {
    if (!isHome) {
      router.replace('/')
    }
    // Keep last desk/earn chrome so the FAB and sheet reopen in the same mode.
    openNotifications()
  }

  /** Desktop home switch: lamp opens the desk, ghost opens the vault, in one click. */
  const openDesktopHomeSide = (side: 'send' | 'fund') => {
    if (onDollarClick) {
      onDollarClick()
      return
    }
    if (homeSide !== side) setHomeSide(side)
    if (!isAuthed) {
      requireAuth(() => {})
      return
    }
    openRoutingDesk()
  }

  const toggleHomeSideLikeSwipe = () => {
    // Same side flip as card swipe, but with the slower FAB motion.
    setHomeSide(homeSide === 'fund' ? 'send' : 'fund', 'fab')
  }

  const handleCenterButtonClick = () => {
    if (onDollarClick) {
      onDollarClick()
      return
    }

    // Auth only — never auto-open the desk after signup/sign-in.
    // Desk opens only from an intentional FAB tap while already signed in.
    if (!isAuthed) {
      requireAuth(() => {})
      return
    }

    // Desktop home: the button opens the pop-up for the card in focus.
    // It does not switch cards. Phone keeps the double-tap side flip.
    if (isHome && window.matchMedia('(min-width: 1200px)').matches) {
      openRoutingDesk()
      return
    }

    // Home + signed in: double-tap flips desk ↔ Phantom (card swipe shortcut).
    // Single tap still opens the desk sheet.
    if (isHome) {
      const now = Date.now()
      const sinceLast = now - lastFabTapAtRef.current
      lastFabTapAtRef.current = now
      if (sinceLast > 0 && sinceLast < FAB_DOUBLE_TAP_MS) {
        if (fabSingleTapTimerRef.current != null) {
          window.clearTimeout(fabSingleTapTimerRef.current)
          fabSingleTapTimerRef.current = null
        }
        lastFabTapAtRef.current = 0
        toggleHomeSideLikeSwipe()
        return
      }
      if (fabSingleTapTimerRef.current != null) {
        window.clearTimeout(fabSingleTapTimerRef.current)
      }
      fabSingleTapTimerRef.current = window.setTimeout(() => {
        fabSingleTapTimerRef.current = null
        openRoutingDesk()
      }, FAB_DOUBLE_TAP_MS)
      return
    }

    openRoutingDesk()
  }

  const desktopHome = isHome && isDesktopLayout
  const cornerSwitch = desktopHome && authReady && isAuthed
  const signupHandoff =
    cornerSwitch && arrivalSource === 'signup' && arrivalPhase === 'arrive'
  const sendFocused = homeSide !== 'fund'

  const switchEl = (corner: boolean, leaving = false) => (
    <div
      className={clsx('home-side-switch', {
        'home-side-switch--corner': corner,
        'home-side-switch--leaving': leaving,
        'is-fund': !sendFocused,
        'is-highlighted': isHighlighted && !leaving,
        'is-money-moving': sendFocused && deskMarkMotion === 'money' && !leaving,
      })}
      aria-hidden={leaving || undefined}
    >
      <span
        className={clsx('home-side-switch-thumb', {
          'home-side-switch-thumb--trial': Boolean(trialChrome) && !sendFocused,
        })}
        style={
          {
            transform: `translateX(${homeSideProgress * (corner ? 60 : 100)}px)`,
            transition: 'none',
            ...(trialChrome && !sendFocused
              ? { ['--fab-binance-trial-bg' as string]: trialChrome.onBackground }
              : null),
          } as CSSProperties
        }
        aria-hidden
      >
        <span
          className={clsx('fab-content-overlay', {
            'fab-content-overlay--visible': isHighlighted,
          })}
        >
          <span className="fab-avatar-container">
            <Image
              src={resolveFabAvatarUrl(lastAvatar) || FAB_SAFE_AVATAR}
              alt=""
              width={72}
              height={72}
              className="fab-avatar-image"
              unoptimized
            />
          </span>
        </span>
      </span>
      <button
        type="button"
        className="home-side-switch-btn home-side-switch-btn--send"
        aria-label="Open routing desk. Lamp."
        onClick={() => {
          if (!leaving) openDesktopHomeSide('send')
        }}
        onPointerUp={(e) => {
          if (e.pointerType === 'mouse' || e.pointerType === 'touch' || e.pointerType === 'pen') {
            e.currentTarget.blur()
          }
        }}
        onMouseEnter={() => {
          if (!isAuthed) prefetchAuthImages()
        }}
        tabIndex={leaving ? -1 : undefined}
      >
        <DeskMark
          size={corner ? 34 : 50}
          className="fab-desk-glyph desk-mark-fab"
          motion={sendFocused ? deskMarkMotion : 'idle'}
          eye={sendFocused ? '#AB9FF2' : '#F4F2FB'}
        />
      </button>
      <button
        type="button"
        className="home-side-switch-btn home-side-switch-btn--fund"
        aria-label="Open vault. Ghost."
        onClick={() => {
          if (!leaving) openDesktopHomeSide('fund')
        }}
        tabIndex={leaving ? -1 : undefined}
        onPointerUp={(e) => {
          if (e.pointerType === 'mouse' || e.pointerType === 'touch' || e.pointerType === 'pen') {
            e.currentTarget.blur()
          }
        }}
        onMouseEnter={() => {
          if (!isAuthed) prefetchAuthImages()
        }}
      >
        <EarnModeMark
          width={corner ? 27 : 40}
          className="fab-desk-glyph"
          active={!sendFocused}
        />
      </button>
    </div>
  )

  const fab = desktopHome ? (
    <>
      {switchEl(cornerSwitch)}
      {signupHandoff ? switchEl(false, true) : null}
    </>
  ) : (
    <div className="dollar-sign-container" style={{ position: 'relative' }}>
      <button
        className={clsx('dollar-sign-contained', 'fab-dollar', {
          'is-manual': isAuthed,
          'is-autonomous': !isAuthed,
          'fab-highlighted': isHighlighted,
          'fab-dollar--earn': isEarnFab,
          'fab-dollar--binance-trial': Boolean(trialChrome),
          'fab-dollar--fab-flip': homeSideMotion === 'fab',
          'fab-dollar--money-moving': !isEarnFab && deskMarkMotion === 'money',
        })}
        style={
          {
            ['--desk-mark-eye' as string]: '#AB9FF2',
            ...(trialChrome
              ? { ['--fab-binance-trial-bg' as string]: trialChrome.onBackground }
              : null),
          } as CSSProperties
        }
        aria-label={
          isDesktopLayout
            ? isEarnFab
              ? 'Open vault'
              : 'Open routing desk'
            : isEarnFab
              ? 'Open Earn desk. Double-tap to switch to desk cards.'
              : 'Open FX desk. Double-tap to switch to Phantom cards.'
        }
        onClick={handleCenterButtonClick}
        onPointerUp={(e) => {
          // Drop sticky mouse/touch focus so no blue ring remains after click.
          // Keyboard focus stays via :focus-visible.
          if (e.pointerType === 'mouse' || e.pointerType === 'touch' || e.pointerType === 'pen') {
            e.currentTarget.blur()
          }
        }}
        onMouseEnter={() => {
          if (!isAuthed) prefetchAuthImages()
        }}
        onTouchStart={() => {
          if (!isAuthed) prefetchAuthImages()
        }}
        type="button"
      >
        <div className="fab-content-base fab-icon-crossfade" aria-hidden>
          <span className="fab-icon-layer" style={{ opacity: lampOpacity }}>
            <DeskMark
              size={50}
              className="fab-desk-glyph desk-mark-fab"
              motion={deskMarkMotion}
              eye="#AB9FF2"
            />
          </span>
          <span className="fab-icon-layer" style={{ opacity: ghostOpacity }}>
            <EarnModeMark width={earnMarkWidth} className="fab-desk-glyph" active />
          </span>
        </div>
        <div
          className={clsx('fab-content-overlay', {
            'fab-content-overlay--visible': isHighlighted,
          })}
        >
          <div className="fab-avatar-container">
            <Image
              src={resolveFabAvatarUrl(lastAvatar) || FAB_SAFE_AVATAR}
              alt="FAB avatar"
              width={72}
              height={72}
              className="fab-avatar-image"
              unoptimized
            />
          </div>
        </div>
      </button>
      <div className="nav-label" aria-hidden="true" />
    </div>
  )

  // Desk sheet owns the lower screen — home glass/FAB must not cut the feed.
  if (isNotificationsOpen) {
    return null
  }

  return (
    <div className="bottom-menu">
      <div className="bottomBarFrame">
        <div className="bottom-glass-wrapper bottom-glass-wrapper-mobile">
          <div className="bottom-glass-offset">
            <Image
              src="/assets/core/glass-bottom-2.png"
              alt=""
              className="bottom-glass-texture"
              width={700}
              height={600}
              unoptimized
            />
          </div>
        </div>
        <div className="nav-container nav-container-mobile">{fab}</div>
      </div>
      <div className="bottom-menu-container bottom-menu-container-desktop">
        <div className="bottom-glass-wrapper bottom-glass-wrapper-desktop">
          <Image
            src="/assets/core/glass-bottom-2.png"
            alt=""
            className="bottom-glass-texture"
            width={700}
            height={600}
            unoptimized
          />
        </div>
        <div className="nav-container nav-container-desktop">{fab}</div>
      </div>
    </div>
  )
}
