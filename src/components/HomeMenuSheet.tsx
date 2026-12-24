'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { useHomeMenuSheet } from '@/store/useHomeMenuSheet'
import { useProfileEditSheet } from '@/store/useProfileEditSheet'
import { useUserProfileStore } from '@/store/userProfile'
import { useNotificationsStore } from '@/state/notifications'
import { useRoutingAiStore } from '@/store/routingAi'
import { useEarnAgentStore } from '@/store/earnAgent'
import { isAgentConnected } from '@/lib/agent/agentConnection'
import {
  FROM_COUNTRIES,
  TO_COUNTRIES,
  menuRoute,
  routeHasRate,
  routeHeadline,
} from '@/lib/menu/currentRoute'
import { useMenuRoute } from '@/store/useMenuRoute'
import RouteStack from './RouteStack'
import CursorMenuPage from './CursorMenuPage'
import { useDeskChromeStore } from '@/store/deskChrome'
import { disconnectAgent } from '@/lib/agent/disconnectAgent'
import { unlockVaultInPhantom } from '@/lib/vault/unlockVaultInPhantom'
import { appLanguageLabel, useAppLanguage, type AppLanguage } from '@/store/useAppLanguage'
import { USER_PLACEHOLDER_AVATAR } from '@/lib/avatarAssets'
import { doc, onSnapshot } from 'firebase/firestore'
import { isKycApproved } from '@/lib/restrictions'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { logout } from '@/lib/logout'
import { useFxRates } from '@/lib/exchangeRates/useFxRates'
import { formatDeskRateMtPerZar } from '@/lib/desk/deskMoneyFormat'
import { MZN_PER_ZAR, sellMznPerZar } from '@/lib/mznZar'
import { videoTileStill } from '@/lib/desk/videoTileStills'
import VideoTileMedia from './VideoTileMedia'
import HomeMenuWide from './HomeMenuWide'
import ActivityPage from './ActivityPage'
import styles from './HomeMenuSheet.module.css'

const ROUTE_STILL = videoTileStill('route')
const CURSOR_ICON = '/assets/agents/cursor.png'
const MENU_MS = 250

type MenuScreen = 'menu' | 'routes' | 'language' | 'cursor' | 'activity'

function ActivityBarsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 20v-6M12 20V5M18 20v-9" stroke="#5E5E66" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

/** Languages in the stack. A new language is one more entry here. */
const LANGUAGE_OPTIONS: { code: AppLanguage; name: string; native?: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'pt', name: 'Português', native: 'Portuguese' },
]

/** Strip look by depth behind the front card (1 = nearest): paler and quieter further back. */
const STRIP_TONES = [
  { bg: '#faf9fe', ink: 1 },
  { bg: '#faf9fe', ink: 1 },
  { bg: '#f6f4fc', ink: 0.78 },
  { bg: '#f2f0fa', ink: 0.6 },
  { bg: '#eeecf7', ink: 0.46 },
  { bg: '#eae8f4', ink: 0.36 },
]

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
  const cursorConnected = isAgentConnected({ deskAiState, earnAgent })
  const [reducedMotion, setReducedMotion] = useState(false)
  const [wideDesktop, setWideDesktop] = useState(false)

  const [maskedPhone, setMaskedPhone] = useState('··· ····')
  const [kycApproved, setKycApproved] = useState(false)
  const [screen, setScreen] = useState<MenuScreen>('menu')
  const panelsRef = useRef<HTMLDivElement>(null)
  const [mounted, setMounted] = useState(false)
  const [visible, setVisible] = useState(false)
  const [openClass, setOpenClass] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)

  const face = avatarUrl || USER_PLACEHOLDER_AVATAR
  const languageValue = appLanguageLabel(language)

  const routeFrom = useMenuRoute((st) => st.from)
  const routeTo = useMenuRoute((st) => st.to)
  const setRouteFrom = useMenuRoute((st) => st.setFrom)
  const setRouteTo = useMenuRoute((st) => st.setTo)
  const route = menuRoute(routeFrom, routeTo)
  const [soon, setSoon] = useState<string | null>(null)
  const soonTimer = useRef<number | null>(null)
  const showSoon = (key: string) => {
    setSoon(key)
    if (soonTimer.current) window.clearTimeout(soonTimer.current)
    soonTimer.current = window.setTimeout(() => setSoon(null), 1500)
  }
  useEffect(
    () => () => {
      if (soonTimer.current) window.clearTimeout(soonTimer.current)
    },
    []
  )

  const rateLine = useMemo(() => {
    const live =
      typeof fxRates?.rates?.MZN === 'number' && fxRates.rates.MZN > 0
        ? sellMznPerZar(fxRates.rates.MZN)
        : sellMznPerZar(MZN_PER_ZAR)
    return formatDeskRateMtPerZar(live)
  }, [fxRates])

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1200px)')
    const sync = () => setWideDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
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
      setConfirmDisconnect(false)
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
      setConfirmDisconnect(false)
      setScreen('menu')
      delete document.documentElement.dataset.homeMenu
    }, MENU_MS)
    return () => window.clearTimeout(t)
  }, [isOpen])

  useEffect(() => {
    const panels = panelsRef.current
    if (!panels) return
    panels.scrollLeft = 0
    panels.scrollTop = 0
  }, [screen, visible])

  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (wideDesktop) return
      if (confirmLogout || confirmDisconnect) {
        setConfirmLogout(false)
        setConfirmDisconnect(false)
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
  }, [visible, confirmLogout, confirmDisconnect, screen, close, wideDesktop])

  /** "Go to vault": close the menu, open the desk on the Earn side. */
  const goToVault = () => {
    close()
    window.setTimeout(() => {
      useDeskChromeStore.getState().setMode('earn')
      openDesk()
    }, MENU_MS + 40)
  }

  /** "Unlock vault": the wallet connects in Phantom's browser (here directly if already inside it). */
  const unlockVault = async () => {
    const result = await unlockVaultInPhantom()
    if (result === 'connected') goToVault()
  }

  const confirmAndDisconnect = async () => {
    setConfirmDisconnect(false)
    await disconnectAgent()
    setScreen('menu')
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
    if (next !== language) setLanguage(next)
  }

  // Language stack: others sit behind the front card, nearest first.
  const langOthers = LANGUAGE_OPTIONS.filter((o) => o.code !== language).map((o) => o.code)
  const langPeek = langOthers.length <= 3 ? 56 : langOthers.length <= 5 ? 46 : 40

  if (!mounted) return null

  const closeWide = () => {
    close()
    window.setTimeout(() => {
      document.querySelector<HTMLElement>('.home-menu-avatar')?.focus()
    }, MENU_MS)
  }

  if (wideDesktop) {
    const wide = visible ? (
      <HomeMenuWide
        openClass={openClass}
        reducedMotion={reducedMotion}
        face={face}
        maskedPhone={maskedPhone}
        kycApproved={kycApproved}
        language={language}
        setLanguage={setLanguage}
        cursorConnected={cursorConnected}
        routeFrom={routeFrom}
        routeTo={routeTo}
        setRouteFrom={setRouteFrom}
        setRouteTo={setRouteTo}
        rateLine={rateLine}
        soon={soon}
        showSoon={showSoon}
        confirmLogout={confirmLogout}
        confirmDisconnect={confirmDisconnect}
        setConfirmLogout={setConfirmLogout}
        setConfirmDisconnect={setConfirmDisconnect}
        onClose={closeWide}
        onOpenAccount={openAccount}
        onLogout={confirmAndLogout}
        onDisconnect={() => void confirmAndDisconnect()}
        onUnlock={unlockVault}
        onGoToVault={goToVault}
      />
    ) : null
    return createPortal(wide, document.body)
  }

  const menuOff: 'left' | 'right' = 'left'
  const subOff: 'left' | 'right' = 'right'

  const menu = visible ? (
    <div
      className={`${styles.root}${wideDesktop ? ` ${styles.rootDesktop}` : ''}`}
      role="dialog"
      aria-modal={wideDesktop ? undefined : true}
      aria-label="Menu"
    >
      {/* Full-window dim (desk parity on desktop). Frame stays phone-width centred. */}
      <button
        type="button"
        className={`${styles.overlay}${openClass ? ` ${styles.overlayOpen}` : ''}`}
        aria-label="Close menu"
        onClick={close}
      />

      <div className={styles.frame}>
        {wideDesktop ? null : (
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
        )}

        <div className={`${styles.card}${openClass ? ` ${styles.cardOpen}` : ''}`}>
          <div ref={panelsRef} className={styles.panels}>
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
                      aria-label="Activity"
                      onClick={() => setScreen('activity')}
                      tabIndex={screen === 'menu' ? 0 : -1}
                    >
                      <ActivityBarsIcon />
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
                  aria-label={`Route: ${routeHeadline(route)}`}
                  tabIndex={screen === 'menu' ? 0 : -1}
                >
                  <VideoTileMedia
                    still={ROUTE_STILL}
                    mediaClassName={styles.routeMedia}
                    objectPosition="center 60%"
                    autoPlay={!reducedMotion}
                  />
                  <span className={styles.routeTint} aria-hidden />
                  <span className={styles.routeTop}>
                    <span className={styles.routeKicker}>Route</span>
                  </span>
                  <span className={styles.routeBottom}>
                    <span className={styles.routeHeadline}>
                      {route.from.name}
                      <br />
                      to {route.to.name}
                    </span>
                    <span className={styles.routeFlags} aria-hidden>
                      <Image src={route.from.flag} alt="" width={38} height={38} className={styles.routeFlag} unoptimized />
                      <Image
                        src={route.to.flag}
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
                    onClick={() => setScreen('cursor')}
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

            {/* —— Route (board 103.3): From / To stacks, rate below —— */}
            <div
              className={`${styles.panel} ${styles.panelLang} ${styles.panelRoute} ${panelClass(screen === 'routes', subOff)}`}
              aria-hidden={screen !== 'routes'}
            >
              <div className={styles.langHeader}>
                <button
                  type="button"
                  className={styles.langBack}
                  aria-label="Back"
                  onClick={() => setScreen('menu')}
                  tabIndex={screen === 'routes' ? 0 : -1}
                >
                  <BackChevronIcon />
                </button>
                <h2 className={styles.langTitle}>Route</h2>
              </div>

              <div className={styles.routeStacks}>
                <RouteStack
                  label="From"
                  countries={FROM_COUNTRIES}
                  selected={routeFrom}
                  onSelect={setRouteFrom}
                  soonCode={soon?.startsWith('from:') ? soon.slice(5) : null}
                  onSoon={(code) => showSoon(`from:${code}`)}
                  active={screen === 'routes'}
                  soonText="Coming soon"
                />
                <RouteStack
                  label="To"
                  countries={TO_COUNTRIES}
                  selected={routeTo}
                  onSelect={setRouteTo}
                  soonCode={soon?.startsWith('to:') ? soon.slice(3) : null}
                  onSoon={(code) => showSoon(`to:${code}`)}
                  active={screen === 'routes'}
                  soonText="Coming soon"
                />
                <span className={styles.swapBtn} aria-disabled="true" role="img" aria-label="Flip route (not available yet)">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 8h13M14 4l4 4-4 4" />
                    <path d="M20 16H7M10 12l-4 4 4 4" />
                  </svg>
                </span>
              </div>

              <div className={styles.rateTile}>
                <span className={styles.rateLabel}>Today’s rate</span>
                <span className={styles.rateFigure}>{routeHasRate(routeFrom, routeTo) ? rateLine : '—'}</span>
              </div>
            </div>

            {/* —— Cursor (boards 103.4–103.7) —— */}
            <div
              className={`${styles.panel} ${styles.panelLang} ${styles.panelCursor} ${panelClass(screen === 'cursor', subOff)}`}
              aria-hidden={screen !== 'cursor'}
            >
              <CursorMenuPage
                active={screen === 'cursor'}
                onBack={() => setScreen('menu')}
                onUnlock={unlockVault}
                onGoToVault={goToVault}
                onDisconnect={() => setConfirmDisconnect(true)}
                backIcon={<BackChevronIcon />}
              />
            </div>

            <div
              className={`${styles.panel} ${styles.panelActivity} ${panelClass(screen === 'activity', subOff)}`}
              aria-hidden={screen !== 'activity'}
            >
              <ActivityPage
                wide={false}
                active={screen === 'activity'}
                language={language}
                reducedMotion={reducedMotion}
                onBack={() => setScreen('menu')}
                backIcon={<BackChevronIcon />}
              />
            </div>

            {/* —— Language (board 102.2): stacked cards, front = in use —— */}
            <div
              className={`${styles.panel} ${styles.panelLang} ${panelClass(screen === 'language', subOff)}`}
              aria-hidden={screen !== 'language'}
            >
              <div className={styles.langHeader}>
                <button
                  type="button"
                  className={styles.langBack}
                  aria-label="Back"
                  onClick={() => setScreen('menu')}
                  tabIndex={screen === 'language' ? 0 : -1}
                >
                  <BackChevronIcon />
                </button>
                <h2 className={styles.langTitle}>{language === 'pt' ? 'Idioma' : 'Language'}</h2>
              </div>

              <div
                className={styles.langStack}
                style={{ ['--peek' as string]: `${langPeek}px` }}
                role="group"
                aria-label={language === 'pt' ? 'Idioma' : 'Language'}
              >
                {LANGUAGE_OPTIONS.map((opt) => {
                  const isFront = opt.code === language
                  const depth = isFront ? 0 : langOthers.indexOf(opt.code) + 1
                  const fromBack = langOthers.length - depth
                  const itemStyle = isFront
                    ? {
                        top: `${langOthers.length * langPeek}px`,
                        height: `calc(100% - ${langOthers.length * langPeek}px)`,
                        left: 0,
                        right: 0,
                        zIndex: langOthers.length + 2,
                      }
                    : {
                        top: `${fromBack * langPeek}px`,
                        height: `${langPeek + 28}px`,
                        left: depth * 9,
                        right: depth * 9,
                        zIndex: fromBack + 1,
                      }
                  const tone = STRIP_TONES[Math.min(depth, STRIP_TONES.length - 1)]
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      className={`${styles.langItem} ${isFront ? styles.langItemFront : ''}`}
                      style={itemStyle}
                      onClick={() => selectLanguage(opt.code)}
                      aria-pressed={isFront}
                      aria-label={opt.native ? `${opt.name}, ${opt.native}` : opt.name}
                      tabIndex={screen === 'language' ? 0 : -1}
                    >
                      <span
                        className={styles.langBgStrip}
                        style={{ background: isFront ? '#faf9fe' : tone.bg }}
                        aria-hidden
                      />
                      <span className={styles.langBgFront} aria-hidden />
                      <span className={styles.langStripBody} style={{ opacity: isFront ? 0 : tone.ink }} aria-hidden>
                        <span className={styles.langStripName}>{opt.name}</span>
                        {opt.native ? <span className={styles.langStripNative}>{opt.native}</span> : null}
                        <span className={styles.langRing} />
                      </span>
                      <span className={styles.langFrontBody} style={{ opacity: isFront ? 1 : 0 }} aria-hidden>
                        <span className={styles.langFrontTop}>
                          <span className={styles.langInUse}>{language === 'pt' ? 'Em uso' : 'In use'}</span>
                          <span className={styles.langTick}>
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M5 12l5 5 9-10" />
                            </svg>
                          </span>
                        </span>
                        <span className={styles.langFrontName}>{opt.name}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {confirmDisconnect ? (
            <div className={styles.confirmBackdrop} role="presentation">
              <div className={styles.confirmCard} role="alertdialog" aria-labelledby="home-menu-disconnect-title">
                <p id="home-menu-disconnect-title" className={styles.confirmTitle}>
                  Disconnect Cursor?
                </p>
                <div className={styles.confirmActions}>
                  <button type="button" className={styles.confirmCancel} onClick={() => setConfirmDisconnect(false)}>
                    Cancel
                  </button>
                  <button type="button" className={styles.confirmLogout} onClick={() => void confirmAndDisconnect()}>
                    Disconnect
                  </button>
                </div>
              </div>
            </div>
          ) : null}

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
