'use client'

import type { CSSProperties } from 'react'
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
import { useDeskMarkHomeMotion } from '@/hooks/useDeskMarkHomeMotion'
import { openHomeDesk } from '@/lib/desk/openHomeDesk'
import { useDesktopLayout } from '@/lib/desk/useDesktopLayout'
import {
  BINANCE_HEADER_TRIAL_ACTIVE,
  getBinanceHeaderTrialChrome,
  isBinanceHeaderTrialActive,
} from '@/lib/trial/binanceHeaderTrial'
import '@/styles/bottom-glass.css'
import '@/styles/home-card-sides.css'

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
  const { isAuthed, requireAuth } = useAuthStore()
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
  const openRoutingDesk = () => {
    if (!isHome) {
      router.replace('/')
    }
    // Keep last desk/earn chrome so the FAB and sheet reopen in the same mode.
    openNotifications()
  }

  /**
   * Home switch: first tap chooses a side. A tap on the side already selected
   * opens that desk. Read the live store so a second tap still counts while
   * the thumb is sliding.
   */
  const chooseHomeSide = (side: 'send' | 'fund') => {
    if (onDollarClick) {
      onDollarClick()
      return
    }
    if (useNotificationsStore.getState().isNotificationsOpen) return
    if (!isAuthed && !isDesktopLayout) {
      // Phone signed out: touching home still opens sign-in.
      requireAuth(() => {})
      return
    }
    const current = useDeskChromeStore.getState().homeSide
    if (current !== side) {
      setHomeSide(side)
      return
    }
    const openDesk = () => openHomeDesk(side)
    if (!isAuthed) {
      // Desktop signed out: selected logo opens sign-in, then that desk.
      requireAuth(openDesk)
      return
    }
    openDesk()
  }

  const handleCenterButtonClick = () => {
    if (onDollarClick) {
      onDollarClick()
      return
    }
    if (!isAuthed) {
      requireAuth(() => {})
      return
    }
    openRoutingDesk()
  }

  const desktopHome = isHome && isDesktopLayout
  const homeSwitch = isHome
  const sendFocused = homeSide !== 'fund'

  const switchEl = () => (
    <div
      className={clsx('home-side-switch', {
        'is-fund': !sendFocused,
        'is-highlighted': isHighlighted,
        'is-money-moving': sendFocused && deskMarkMotion === 'money',
      })}
      role="group"
      aria-label="Send or Vault"
    >
      <span
        className={clsx('home-side-switch-thumb', {
          'home-side-switch-thumb--trial': Boolean(trialChrome) && !sendFocused,
        })}
        style={
          {
            transform: `translateX(${homeSideProgress * 100}px)`,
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
        aria-pressed={sendFocused}
        aria-label={sendFocused ? 'Open routing desk' : 'Move to Send'}
        onClick={() => {
          chooseHomeSide('send')
        }}
        onPointerUp={(e) => {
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
      >
        <DeskMark
          size={50}
          className="fab-desk-glyph desk-mark-fab"
          motion={sendFocused ? deskMarkMotion : 'idle'}
          eye={sendFocused ? '#AB9FF2' : '#F4F2FB'}
        />
      </button>
      <button
        type="button"
        className="home-side-switch-btn home-side-switch-btn--fund"
        aria-pressed={!sendFocused}
        aria-label={!sendFocused ? 'Open vault' : 'Move to Vault'}
        onClick={() => {
          chooseHomeSide('fund')
        }}
        onPointerUp={(e) => {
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
      >
        <EarnModeMark
          width={40}
          className="fab-desk-glyph"
          active={!sendFocused}
          animate
          float={!sendFocused}
        />
      </button>
    </div>
  )

  const fab = homeSwitch ? (
    desktopHome ? (
      switchEl()
    ) : (
      <div className="dollar-sign-container" style={{ position: 'relative' }}>
        <div className="home-side-switch-phone">{switchEl()}</div>
        <div className="nav-label" aria-hidden="true" />
      </div>
    )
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
        aria-label={isEarnFab ? 'Open vault' : 'Open routing desk'}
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

  // Phone desk covers the lower screen. Desktop keeps home, including the switch, behind the pop-up.
  if (isNotificationsOpen && !desktopHome) {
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
