'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { Check } from 'lucide-react'
import { useHomeMenuSheet } from '@/store/useHomeMenuSheet'
import { useProfileEditSheet } from '@/store/useProfileEditSheet'
import { useUserProfileStore } from '@/store/userProfile'
import { useNotificationsStore } from '@/state/notifications'
import { useRoutingAiStore } from '@/store/routingAi'
import { useEarnAgentStore } from '@/store/earnAgent'
import { isAgentConnected, isAgentWaiting } from '@/lib/agent/agentConnection'
import { CURRENT_ROUTE, routeHeadline } from '@/lib/menu/currentRoute'
import { appLanguageLabel, useAppLanguage, type AppLanguage } from '@/store/useAppLanguage'
import { USER_PLACEHOLDER_AVATAR } from '@/lib/avatarAssets'
import { doc, onSnapshot } from 'firebase/firestore'
import { isKycApproved } from '@/lib/restrictions'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { logout } from '@/lib/logout'
import { useFxRates } from '@/lib/exchangeRates/useFxRates'
import { formatDeskRateMtPerZar } from '@/lib/desk/deskMoneyFormat'
import { MZN_PER_ZAR, sellMznPerZar } from '@/lib/mznZar'
import styles from './HomeMenuSheet.module.css'

const WHATSAPP_TEAM_URL = 'https://wa.me/27823306256'
const FLAG_MZ = CURRENT_ROUTE.from.flag
const FLAG_ZA = CURRENT_ROUTE.to.flag
const ROUTE_VIDEO = '/assets/menu/route-beach.mp4'
const ROUTE_POSTER = '/assets/menu/route-beach-poster.jpg'
const MENU_WHATSAPP = '/assets/icons/menu-whatsapp.png'
const CURSOR_ICON = '/assets/agents/cursor.png'
const G_LOGO = '/assets/core/Distressed_Charcoal_G_Logo.png'
const MENU_MS = 250

type MenuScreen = 'menu' | 'routes' | 'language'

function LogoutDoorIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 17l5-5-5-5M21 12H9"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CloseXIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path
        d="M2 2l10 10M12 2L2 12"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function BackChevronIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M15 5l-7 7 7 7"
        stroke="#18181B"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function FlipArrowsIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M7 8h11M15 5l3 3-3 3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M17 16H6M9 13l-3 3 3 3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function panelClass(active: boolean, side: 'left' | 'right' | 'center') {
  if (active || side === 'center') return styles.panelActive
  return side === 'left' ? styles.panelLeft : styles.panelRight
}

/**
 * 93.3–93.15 — floating lilac menu card over home with Routes / Language screens.
 */
export default function HomeMenuSheet() {
  const { isOpen, close } = useHomeMenuSheet()
  const openProfileEdit = useProfileEditSheet((s) => s.open)
  const avatarUrl = useUserProfileStore((s) => s.profile.avatarUrl)
  const language = useAppLanguage((s) => s.language)
  const setLanguage = useAppLanguage((s) => s.setLanguage)
  const { rates: fxRates } = useFxRates(['MZN'], { refreshMs: 30_000 })
  const openDesk = useNotificationsStore((s) => s.openNotifications)
  const deskAiState = useRoutingAiStore((s) => s.aiState)
  const earnAgent = useEarnAgentStore((s) => s.agent)
  const waitingPrompt = useEarnAgentStore((s) => s.waitingPrompt)
  const cursorConnected = isAgentConnected({ deskAiState, earnAgent })
  const cursorWaiting = isAgentWaiting({ deskAiState, earnAgent, waitingPrompt })
  const [reducedMotion, setReducedMotion] = useState(false)

  const [maskedPhone, setMaskedPhone] = useState('··· ····')
  const [kycApproved, setKycApproved] = useState(false)
  const [screen, setScreen] = useState<MenuScreen>('menu')
  const [mounted, setMounted] = useState(false)
  const [visible, setVisible] = useState(false)
  const [openClass, setOpenClass] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  const face = avatarUrl || USER_PLACEHOLDER_AVATAR
  const languageValue = appLanguageLabel(language)

  const rateLine = useMemo(() => {
    const live =
      typeof fxRates?.rates?.MZN === 'number' && fxRates.rates.MZN > 0
        ? sellMznPerZar(fxRates.rates.MZN)
        : sellMznPerZar(MZN_PER_ZAR)
    return `${formatDeskRateMtPerZar(live)} today`
  }, [fxRates])

  useEffect(() => {
    setMounted(true)
  }, [])

  // Reduced motion: the route tile shows only the poster, no video.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setReducedMotion(mq.matches)
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const user = getFirebaseAuth().currentUser
    // Only the last four digits are ever shown.
    const last4 = String(user?.phoneNumber || '').replace(/\D/g, '').slice(-4)
    setMaskedPhone(last4 ? `··· ${last4}` : '···')
    if (!user?.uid) {
      setKycApproved(false)
      return
    }
    return onSnapshot(
      doc(getFirestoreDb(), 'users', user.uid),
      (snap) => {
        const d = snap.data()
        setKycApproved(
          isKycApproved(
            typeof d?.kycStatus === 'string' ? d.kycStatus : null,
            typeof d?.kycSessionStatus === 'string' ? d.kycSessionStatus : null
          )
        )
      },
      () => setKycApproved(false)
    )
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      setVisible(true)
      setConfirmLogout(false)
      setScreen('menu')
      document.documentElement.dataset.homeMenu = 'open'
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setOpenClass(true))
      })
      return () => window.cancelAnimationFrame(raf)
    }

    setOpenClass(false)
    const t = window.setTimeout(() => {
      setVisible(false)
      setConfirmLogout(false)
      setScreen('menu')
      delete document.documentElement.dataset.homeMenu
    }, MENU_MS)
    return () => window.clearTimeout(t)
  }, [isOpen])

  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (confirmLogout) {
        setConfirmLogout(false)
        return
      }
      if (screen !== 'menu') {
        setScreen('menu')
        return
      }
      close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible, confirmLogout, screen, close])

  const openExternal = (href: string) => {
    close()
    window.setTimeout(() => {
      window.open(href, '_blank', 'noopener,noreferrer')
    }, MENU_MS)
  }

  /**
   * Cursor tile: the same connect flow as the desk's agent button (offer → waiting →
   * your agent). That flow lives in the desk, so open the desk and show the right step.
   */
  const openCursor = () => {
    close()
    window.setTimeout(() => {
      openDesk()
      window.setTimeout(() => {
        useRoutingAiStore
          .getState()
          .setAiSheet(cursorConnected ? 'agent' : cursorWaiting ? 'waiting' : 'offer')
      }, 450)
    }, MENU_MS + 40)
  }

  const openAccount = () => {
    close()
    window.setTimeout(() => openProfileEdit(), MENU_MS + 40)
  }

  const confirmAndLogout = () => {
    setConfirmLogout(false)
    close()
    window.setTimeout(() => {
      void logout()
    }, MENU_MS)
  }

  const selectLanguage = (next: AppLanguage) => {
    setLanguage(next)
  }

  if (!mounted) return null

  const menuOff: 'left' | 'right' = 'left'
  const subOff: 'left' | 'right' = 'right'

  const menu = visible ? (
    <div className={styles.root} role="dialog" aria-modal="true" aria-label="Menu">
      {/* Full-window dim (desk parity on desktop). Frame stays phone-width centred. */}
      <button
        type="button"
        className={`${styles.overlay}${openClass ? ` ${styles.overlayOpen}` : ''}`}
        aria-label="Close menu"
        onClick={close}
      />

      <div className={styles.frame}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={G_LOGO}
          alt=""
          className={`${styles.logoAbove}${openClass ? ` ${styles.logoAboveOpen}` : ''}`}
        />

        <button
          type="button"
          className={`${styles.closeAbove}${openClass ? ` ${styles.closeAboveOpen}` : ''}`}
          aria-label="Close menu"
          onClick={close}
        >
          <span className={`${styles.closeFace}${openClass ? ` ${styles.closeFaceHidden}` : ''}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={face} alt="" className={styles.closeFaceImg} />
          </span>
          <span className={`${styles.closeX}${openClass ? ` ${styles.closeXShown}` : ''}`}>
            <CloseXIcon />
          </span>
        </button>

        <div className={`${styles.card}${openClass ? ` ${styles.cardOpen}` : ''}`}>
          <div className={styles.panels}>
            {/* —— Menu —— */}
            <div
              className={`${styles.panel} ${styles.panelMenu} ${panelClass(screen === 'menu', menuOff)}`}
              aria-hidden={screen !== 'menu'}
            >
              <div className={styles.inner}>
                {/* Account row (board 104.3): avatar, masked number + status, WhatsApp, Log out. */}
                <div className={styles.accountRow}>
                  <button
                    type="button"
                    className={styles.youRow}
                    onClick={openAccount}
                    aria-label="Account"
                    tabIndex={screen === 'menu' ? 0 : -1}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={face} alt="" className={styles.youAvatar} />
                    <span className={styles.youText}>
                      <span className={styles.phone}>{maskedPhone}</span>
                      <span className={`${styles.statusLine} ${kycApproved ? '' : styles.statusOff}`}>
                        <span className={styles.statusDot} aria-hidden />
                        {kycApproved ? 'Verified' : 'Not verified'}
                      </span>
                    </span>
                  </button>
                  <div className={styles.accountActions}>
                    <button
                      type="button"
                      className={styles.roundBtn}
                      aria-label="WhatsApp support"
                      onClick={() => openExternal(WHATSAPP_TEAM_URL)}
                      tabIndex={screen === 'menu' ? 0 : -1}
                    >
                      <span className={styles.waIcon} aria-hidden>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={MENU_WHATSAPP} alt="" className={styles.waIconImg} width={24} height={24} />
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`${styles.roundBtn} ${styles.logoutBtn}`}
                      aria-label="Log out"
                      onClick={() => setConfirmLogout(true)}
                      tabIndex={screen === 'menu' ? 0 : -1}
                    >
                      <LogoutDoorIcon />
                    </button>
                  </div>
                </div>

                {/* Tile menu (boards 103.1 / 104.3): Route, then Language + Cursor. */}
                <button
                  type="button"
                  className={styles.routeTile}
                  onClick={() => setScreen('routes')}
                  aria-label={`Route: ${routeHeadline()}`}
                  tabIndex={screen === 'menu' ? 0 : -1}
                >
                  {reducedMotion ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={ROUTE_POSTER} alt="" className={styles.routeMedia} draggable={false} />
                  ) : (
                    <video
                      className={styles.routeMedia}
                      src={ROUTE_VIDEO}
                      poster={ROUTE_POSTER}
                      autoPlay
                      muted
                      loop
                      playsInline
                      preload="auto"
                      disablePictureInPicture
                      aria-hidden
                      tabIndex={-1}
                    />
                  )}
                  <span className={styles.routeTint} aria-hidden />
                  <span className={styles.routeTop}>
                    <span className={styles.routeKicker}>Route</span>
                  </span>
                  <span className={styles.routeBottom}>
                    <span className={styles.routeHeadline}>
                      {CURRENT_ROUTE.from.name}
                      <br />
                      to {CURRENT_ROUTE.to.name}
                    </span>
                    <span className={styles.routeFlags} aria-hidden>
                      <Image src={CURRENT_ROUTE.from.flag} alt="" width={38} height={38} className={styles.routeFlag} unoptimized />
                      <Image
                        src={CURRENT_ROUTE.to.flag}
                        alt=""
                        width={38}
                        height={38}
                        className={`${styles.routeFlag} ${styles.routeFlagOverlap}`}
                        unoptimized
                      />
                    </span>
                  </span>
                </button>

                <div className={styles.tileRow}>
                  <button
                    type="button"
                    className={`${styles.midTile} ${styles.langTile}`}
                    onClick={() => setScreen('language')}
                    tabIndex={screen === 'menu' ? 0 : -1}
                  >
                    <span className={styles.midTop}>
                      <span className={styles.midKicker}>Language</span>
                    </span>
                    <span className={styles.midWord}>{languageValue}</span>
                  </button>

                  <button
                    type="button"
                    className={`${styles.midTile} ${styles.cursorTile}`}
                    onClick={openCursor}
                    aria-label={cursorConnected ? 'Cursor, connected' : 'Cursor, not connected'}
                    tabIndex={screen === 'menu' ? 0 : -1}
                  >
                    <span className={styles.midTop}>
                      <span className={styles.cursorIconWrap} aria-hidden>
                        <span className={styles.cursorIcon}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={CURSOR_ICON} alt="" className={styles.cursorIconImg} width={34} height={34} />
                        </span>
                        <span
                          className={`${styles.cursorDot}${cursorConnected ? '' : ` ${styles.cursorDotOff}`}`}
                          aria-hidden
                        />
                      </span>
                    </span>
                    <span className={styles.midWord}>Cursor</span>
                  </button>
                </div>

              </div>
            </div>

            {/* —— Routes (93.15) —— */}
            <div
              className={`${styles.panel} ${styles.panelSub} ${panelClass(screen === 'routes', subOff)}`}
              aria-hidden={screen !== 'routes'}
            >
              <button
                type="button"
                className={styles.backBtn}
                aria-label="Back"
                onClick={() => setScreen('menu')}
                tabIndex={screen === 'routes' ? 0 : -1}
              >
                <BackChevronIcon />
              </button>
              <h2 className={styles.screenTitle}>Routes</h2>
              <p className={styles.screenSub}>Where your money goes.</p>

              <div className={styles.routesCard}>
                <div className={styles.routeRow}>
                  <Image
                    src={FLAG_MZ}
                    alt=""
                    width={42}
                    height={42}
                    className={styles.routeFlag}
                    unoptimized
                  />
                  <div className={styles.routeText}>
                    <span className={styles.routeLabel}>From</span>
                    <span className={styles.routeName}>{CURRENT_ROUTE.from.name}</span>
                  </div>
                </div>
                <div className={styles.routeRow}>
                  <Image
                    src={FLAG_ZA}
                    alt=""
                    width={42}
                    height={42}
                    className={styles.routeFlag}
                    unoptimized
                  />
                  <div className={styles.routeText}>
                    <span className={styles.routeLabel}>To</span>
                    <span className={styles.routeName}>{CURRENT_ROUTE.to.name}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className={styles.flipBtn}
                  aria-label="Flip route"
                  disabled
                  tabIndex={-1}
                >
                  <FlipArrowsIcon />
                </button>
              </div>

              <p className={styles.rateLine}>{rateLine}</p>
            </div>

            {/* —— Language (93.10) —— */}
            <div
              className={`${styles.panel} ${styles.panelSub} ${panelClass(screen === 'language', subOff)}`}
              aria-hidden={screen !== 'language'}
            >
              <button
                type="button"
                className={styles.backBtn}
                aria-label="Back"
                onClick={() => setScreen('menu')}
                tabIndex={screen === 'language' ? 0 : -1}
              >
                <BackChevronIcon />
              </button>
              <h2 className={styles.screenTitle}>Language</h2>
              <p className={styles.screenSub}>For the app and the Routing Manager.</p>

              <div className={styles.langCard}>
                <button
                  type="button"
                  className={styles.langRow}
                  onClick={() => selectLanguage('en')}
                  aria-pressed={language === 'en'}
                  tabIndex={screen === 'language' ? 0 : -1}
                >
                  <span className={styles.langName}>English</span>
                  {language === 'en' ? (
                    <span className={styles.langTick} aria-hidden>
                      <Check size={16} strokeWidth={3} />
                    </span>
                  ) : null}
                </button>
                <button
                  type="button"
                  className={styles.langRow}
                  onClick={() => selectLanguage('pt')}
                  aria-pressed={language === 'pt'}
                  tabIndex={screen === 'language' ? 0 : -1}
                >
                  <span className={styles.langName}>
                    Português
                    <span className={styles.langNative}>Portuguese</span>
                  </span>
                  {language === 'pt' ? (
                    <span className={styles.langTick} aria-hidden>
                      <Check size={16} strokeWidth={3} />
                    </span>
                  ) : null}
                </button>
              </div>
            </div>
          </div>

          {confirmLogout ? (
            <div className={styles.confirmBackdrop} role="presentation">
              <div className={styles.confirmCard} role="alertdialog" aria-labelledby="home-menu-logout-title">
                <p id="home-menu-logout-title" className={styles.confirmTitle}>
                  Log out?
                </p>
                <div className={styles.confirmActions}>
                  <button
                    type="button"
                    className={styles.confirmCancel}
                    onClick={() => setConfirmLogout(false)}
                  >
                    Cancel
                  </button>
                  <button type="button" className={styles.confirmLogout} onClick={confirmAndLogout}>
                    Log out
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  ) : null

  return createPortal(menu, document.body)
}
