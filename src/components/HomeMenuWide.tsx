'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Image from 'next/image'
import {
  FROM_COUNTRIES,
  TO_COUNTRIES,
  menuRoute,
  routeHasRate,
  routeHeadline,
} from '@/lib/menu/currentRoute'
import { languageNameIn, profileCopy } from '@/lib/menu/profileCopy'
import { videoTileStill } from '@/lib/desk/videoTileStills'
import { appLanguageLabel, type AppLanguage } from '@/store/useAppLanguage'
import RouteStack from './RouteStack'
import CursorMenuPage from './CursorMenuPage'
import VideoTileMedia from './VideoTileMedia'
import ActivityPage from './ActivityPage'
import AccountPage from './AccountPage'
import styles from './HomeMenuWide.module.css'

const ROUTE_STILL = videoTileStill('route')
const CURSOR_ICON = '/assets/agents/cursor.png'
const GROW_MS = 280

type MenuScreen = 'menu' | 'routes' | 'language' | 'cursor' | 'activity' | 'account'

function ActivityBarsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 20v-6M12 20V5M18 20v-9" stroke="#5E5E66" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  )
}

const LANGUAGE_OPTIONS: { code: AppLanguage; name: string }[] = [
  { code: 'en', name: 'English' },
  { code: 'pt', name: 'Português' },
]

const FROM_PAD = Math.max(0, TO_COUNTRIES.length - FROM_COUNTRIES.length)
const TO_PAD = Math.max(0, FROM_COUNTRIES.length - TO_COUNTRIES.length)

function CloseXIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function BackChevronIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M15 5l-7 7 7 7" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function LogoutDoorIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16 17l5-5-5-5M21 12H9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

type Grow = {
  left: number
  top: number
  width: number
  height: number
  phase: 'from' | 'to'
}

type Props = {
  openClass: boolean
  reducedMotion: boolean
  face: string
  maskedPhone: string
  kycApproved: boolean
  language: AppLanguage
  setLanguage: (language: AppLanguage) => void
  cursorConnected: boolean
  routeFrom: string
  routeTo: string
  setRouteFrom: (code: string) => void
  setRouteTo: (code: string) => void
  rateLine: string
  soon: string | null
  showSoon: (key: string) => void
  confirmDisconnect: boolean
  setConfirmDisconnect: (v: boolean) => void
  onClose: () => void
  onOpenAccount: () => void
  onDisconnect: () => void
  onUnlock: () => void | Promise<void>
  onGoToVault: () => void
}

export default function HomeMenuWide({
  openClass,
  reducedMotion,
  face,
  maskedPhone,
  kycApproved,
  language,
  setLanguage,
  cursorConnected,
  routeFrom,
  routeTo,
  setRouteFrom,
  setRouteTo,
  rateLine,
  soon,
  showSoon,
  confirmDisconnect,
  setConfirmDisconnect,
  onClose,
  onOpenAccount,
  onDisconnect,
  onUnlock,
  onGoToVault,
}: Props) {
  const copy = profileCopy(language)
  const route = menuRoute(routeFrom, routeTo)
  const languageValue = appLanguageLabel(language)
  const dialogRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const routeTileRef = useRef<HTMLButtonElement>(null)
  const langTileRef = useRef<HTMLButtonElement>(null)
  const cursorTileRef = useRef<HTMLButtonElement>(null)
  const lastTile = useRef<MenuScreen>('routes')
  const [screen, setScreen] = useState<MenuScreen>('menu')
  const [grow, setGrow] = useState<Grow | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [accountClosing, setAccountClosing] = useState(false)
  const [accountHeaderRect, setAccountHeaderRect] = useState<{ left: number; top: number; width: number } | null>(
    null
  )

  const tileFor = (next: MenuScreen) => {
    if (next === 'routes') return routeTileRef.current
    if (next === 'language') return langTileRef.current
    if (next === 'activity' || next === 'account') return null
    return cursorTileRef.current
  }

  const stageBox = () => stageRef.current?.getBoundingClientRect() ?? null

  const openSection = (next: MenuScreen) => {
    lastTile.current = next
    const tile = tileFor(next)
    const stage = stageBox()
    if (!reducedMotion && tile && stage) {
      const r = tile.getBoundingClientRect()
      setGrow({
        left: r.left - stage.left,
        top: r.top - stage.top,
        width: r.width,
        height: r.height,
        phase: 'from',
      })
    } else {
      setGrow(null)
    }
    setLeaving(false)
    setScreen(next)
  }

  const goBack = () => {
    const tile = tileFor(lastTile.current)
    const stage = stageBox()
    if (!reducedMotion && tile && stage) {
      setLeaving(true)
      setGrow({
        left: 0,
        top: 0,
        width: stage.width,
        height: stage.height,
        phase: 'from',
      })
      window.requestAnimationFrame(() => {
        const r = tile.getBoundingClientRect()
        const box = stageBox()
        if (!box) return
        setGrow({
          left: r.left - box.left,
          top: r.top - box.top,
          width: r.width,
          height: r.height,
          phase: 'to',
        })
      })
      window.setTimeout(() => {
        setScreen('menu')
        setGrow(null)
        setLeaving(false)
        tile.focus()
      }, GROW_MS)
      return
    }
    setScreen('menu')
    window.requestAnimationFrame(() => tile?.focus())
  }

  useLayoutEffect(() => {
    if (!grow || grow.phase !== 'from' || screen === 'menu' || leaving) return
    const id = window.requestAnimationFrame(() => {
      setGrow((g) => (g ? { ...g, phase: 'to' } : g))
    })
    return () => window.cancelAnimationFrame(id)
  }, [grow, screen, leaving])

  useEffect(() => {
    if (!grow || grow.phase !== 'to' || leaving || screen === 'menu') return
    const t = window.setTimeout(() => setGrow(null), GROW_MS)
    return () => window.clearTimeout(t)
  }, [grow, leaving, screen])

  useEffect(() => {
    if (!openClass) return
    dialogRef.current?.focus({ preventScroll: true })
  }, [openClass])

  useEffect(() => {
    const home = document.querySelector('.overlay-glass--home')
    const bar = document.querySelector('.bottom-menu')
    home?.setAttribute('inert', '')
    bar?.setAttribute('inert', '')
    return () => {
      home?.removeAttribute('inert')
      bar?.removeAttribute('inert')
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (confirmDisconnect) {
          setConfirmDisconnect(false)
          return
        }
        if (screen === 'account') {
          setAccountClosing(true)
          return
        }
        if (screen !== 'menu') {
          goBack()
          return
        }
        onClose()
        return
      }
      if (e.key !== 'Tab') return
      const root = dialogRef.current
      if (!root) return
      const items = Array.from(
        root.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1 && el.offsetParent !== null)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (e.shiftKey && (active === first || active === root || !root.contains(active))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (active === last || !root.contains(active))) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirmDisconnect, onClose, setConfirmDisconnect, screen, goBack])

  const sectionTitle =
    screen === 'routes'
      ? copy.route
      : screen === 'language'
        ? copy.language
        : screen === 'activity'
          ? copy.activity
          : screen === 'account'
            ? copy.account
            : 'Cursor'

  const stageNow = stageRef.current
  const growStyle = grow
    ? grow.phase === 'to' && !leaving && stageNow
      ? {
          left: 0,
          top: 0,
          width: stageNow.clientWidth,
          height: stageNow.clientHeight,
          borderRadius: 0,
        }
      : {
          left: grow.left,
          top: grow.top,
          width: grow.width,
          height: grow.height,
          borderRadius: 28,
        }
    : undefined

  const sectionActive = screen !== 'menu'

  return (
    <div className={styles.root}>
      <button
        type="button"
        className={`${styles.overlay}${openClass ? ` ${styles.overlayOpen}` : ''}`}
        aria-label="Close"
        onClick={onClose}
      />

      <div
        ref={dialogRef}
        className={`${styles.dialog}${openClass ? ` ${styles.dialogOpen}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={copy.route === 'Rota' ? 'Perfil' : 'Profile'}
        tabIndex={-1}
      >
        <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
          <CloseXIcon />
        </button>

        {screen === 'menu' ? (
          <div className={styles.profileHead}>
            <button
              type="button"
              className={styles.youRow}
              onClick={() => {
                const rect = document
                  .querySelector<HTMLElement>('[data-account-header-avatar]')
                  ?.getBoundingClientRect()
                setAccountHeaderRect(rect ? { left: rect.left, top: rect.top, width: rect.width } : null)
                setAccountClosing(false)
                openSection('account')
              }}
              aria-label="Account"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={face} alt="" className={styles.youAvatar} data-account-header-avatar="" />
              <span className={styles.youText}>
                <span className={styles.phone}>{maskedPhone}</span>
                <span className={`${styles.statusLine}${kycApproved ? '' : ` ${styles.statusOff}`}`}>
                  <span className={styles.statusDot} aria-hidden />
                  {kycApproved ? copy.verified : copy.notVerified}
                </span>
              </span>
            </button>
            <div className={styles.headActions}>
              <button
                type="button"
                className={styles.roundBtn}
                aria-label={copy.activity}
                onClick={() => openSection('activity')}
              >
                <ActivityBarsIcon />
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.sectionHead}>
            <button
              type="button"
              className={styles.roundBtn}
              aria-label="Back"
              onClick={() => {
                if (screen === 'account') setAccountClosing(true)
                else goBack()
              }}
            >
              <BackChevronIcon />
            </button>
            <h2 className={styles.sectionTitle}>{sectionTitle}</h2>
          </div>
        )}

        <div ref={stageRef} className={styles.stage}>
          <div
            className={`${styles.menu}${
              sectionActive && (screen === 'activity' || screen === 'account') && !reducedMotion
                ? ` ${screen === 'account' ? styles.menuFadeOut : styles.menuSlideOut}`
                : ''
            }${sectionActive && screen !== 'activity' && screen !== 'account' && !reducedMotion ? ` ${styles.menuHidden}` : ''}${
              sectionActive && reducedMotion ? ` ${styles.fadeOut}` : ''
            }`}
            aria-hidden={sectionActive}
          >
            <button
              ref={routeTileRef}
              type="button"
              className={styles.routeTile}
              onClick={() => openSection('routes')}
              aria-label={`${copy.route}: ${routeHeadline(route)}`}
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
                <span className={styles.routeKicker}>{copy.route}</span>
              </span>
              <span className={styles.routeBottom}>
                <span className={styles.routeHeadline}>
                  {route.from.name}
                  <br />
                  {language === 'pt' ? 'para' : 'to'} {route.to.name}
                </span>
                <span className={styles.routeFlags} aria-hidden>
                  <Image src={route.from.flag} alt="" width={84} height={84} className={styles.routeFlag} unoptimized />
                  <Image
                    src={route.to.flag}
                    alt=""
                    width={84}
                    height={84}
                    className={`${styles.routeFlag} ${styles.routeFlagOverlap}`}
                    unoptimized
                  />
                </span>
              </span>
            </button>

            <div className={styles.sideCol}>
              <button
                ref={langTileRef}
                type="button"
                className={`${styles.midTile} ${styles.langTile}`}
                onClick={() => openSection('language')}
                aria-label={`${copy.language}: ${languageValue}`}
                tabIndex={screen === 'menu' ? 0 : -1}
              >
                <span className={styles.midKicker}>{copy.language}</span>
                <span className={styles.midWord}>{languageValue}</span>
              </button>
              <button
                ref={cursorTileRef}
                type="button"
                className={`${styles.midTile} ${styles.cursorTile}`}
                onClick={() => openSection('cursor')}
                aria-label={cursorConnected ? 'Cursor, connected' : 'Cursor, not connected'}
                tabIndex={screen === 'menu' ? 0 : -1}
              >
                <span className={styles.cursorIconWrap} aria-hidden>
                  <span className={styles.cursorIcon}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={CURSOR_ICON} alt="" className={styles.cursorIconImg} width={46} height={46} />
                  </span>
                  <span className={`${styles.cursorDot}${cursorConnected ? '' : ` ${styles.cursorDotOff}`}`} />
                </span>
                <span className={styles.midWord}>Cursor</span>
              </button>
            </div>
          </div>

          {sectionActive ? (
            <div
              className={`${styles.section}${growStyle ? ` ${styles.sectionGrow}` : ''}${
                screen === 'activity' && !reducedMotion ? ` ${styles.sectionSlideIn}` : ''
              }${reducedMotion ? ` ${styles.sectionFade}` : ''}${leaving ? ` ${styles.sectionLeave}` : ''}`}
              style={growStyle}
            >
              {screen === 'routes' ? (
                <div className={styles.routePage}>
                  <div className={styles.routeStacks}>
                    <RouteStack
                      label={copy.from}
                      countries={FROM_COUNTRIES}
                      selected={routeFrom}
                      onSelect={setRouteFrom}
                      soonCode={soon?.startsWith('from:') ? soon.slice(5) : null}
                      onSoon={(code) => showSoon(`from:${code}`)}
                      active={screen === 'routes'}
                      soonText={copy.comingSoon}
                      wide
                      widePad={FROM_PAD}
                    />
                    <RouteStack
                      label={copy.to}
                      countries={TO_COUNTRIES}
                      selected={routeTo}
                      onSelect={setRouteTo}
                      soonCode={soon?.startsWith('to:') ? soon.slice(3) : null}
                      onSoon={(code) => showSoon(`to:${code}`)}
                      active={screen === 'routes'}
                      soonText={copy.comingSoon}
                      wide
                      widePad={TO_PAD}
                    />
                    <span className={styles.swapBtn} aria-disabled="true" role="img" aria-label="Flip route (not available yet)">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M4 8h13M14 4l4 4-4 4" />
                        <path d="M20 16H7M10 12l-4 4 4 4" />
                      </svg>
                    </span>
                  </div>
                  <div className={styles.routeSide}>
                    <div className={styles.routePic}>
                      <VideoTileMedia
                        still={ROUTE_STILL}
                        mediaClassName={styles.routeMedia}
                        objectPosition="center 60%"
                        autoPlay={!reducedMotion}
                      />
                    </div>
                    <div className={styles.rateCard}>
                      <span className={styles.rateLabel}>{copy.todaysRate}</span>
                      <span className={styles.rateFigure}>{routeHasRate(routeFrom, routeTo) ? rateLine : '—'}</span>
                    </div>
                  </div>
                </div>
              ) : null}

              {screen === 'language' ? (
                <div className={styles.langPage} role="group" aria-label={copy.language}>
                  {LANGUAGE_OPTIONS.map((opt) => {
                    const inUse = opt.code === language
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        className={`${styles.langCard}${inUse ? ` ${styles.langCardOn}` : ''}`}
                        onClick={() => {
                          if (!inUse) setLanguage(opt.code)
                        }}
                        aria-pressed={inUse}
                        aria-label={inUse ? `${opt.name}, ${copy.inUse}` : opt.name}
                      >
                        <span className={styles.langCardTop}>
                          {inUse ? <span className={styles.langInUse}>{copy.inUse}</span> : <span />}
                          {inUse ? (
                            <span className={styles.langTick} aria-hidden>
                              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M5 12l5 5 9-10" />
                              </svg>
                            </span>
                          ) : (
                            <span className={styles.langRing} aria-hidden />
                          )}
                        </span>
                        <span className={styles.langCardBottom}>
                          {inUse ? null : (
                            <span className={styles.langOtherName}>{languageNameIn(language, opt.code)}</span>
                          )}
                          <span className={styles.langName}>{opt.name}</span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : null}

              {screen === 'activity' ? (
                <ActivityPage
                  wide
                  active={screen === 'activity'}
                  language={language}
                  reducedMotion={reducedMotion}
                  onBack={goBack}
                  backIcon={<BackChevronIcon />}
                />
              ) : null}

              {screen === 'account' ? (
                <AccountPage
                  wide
                  active={screen === 'account'}
                  language={language}
                  reducedMotion={reducedMotion}
                  face={face}
                  headerRect={accountHeaderRect}
                  closing={accountClosing}
                  onBack={() => setAccountClosing(true)}
                  onClosed={() => {
                    setAccountClosing(false)
                    setScreen('menu')
                  }}
                  backIcon={<BackChevronIcon />}
                />
              ) : null}

              {screen === 'cursor' ? (
                <CursorMenuPage
                  active={screen === 'cursor'}
                  onBack={goBack}
                  onUnlock={onUnlock}
                  onGoToVault={onGoToVault}
                  onDisconnect={() => setConfirmDisconnect(true)}
                  backIcon={<BackChevronIcon />}
                  wide
                />
              ) : null}
            </div>
          ) : null}
        </div>

        {confirmDisconnect ? (
          <div className={styles.confirmBackdrop} role="presentation">
            <div className={styles.confirmCard} role="alertdialog" aria-labelledby="home-menu-wide-disconnect-title">
              <p id="home-menu-wide-disconnect-title" className={styles.confirmTitle}>
                {copy.disconnectAsk}
              </p>
              <div className={styles.confirmActions}>
                <button type="button" className={styles.confirmCancel} onClick={() => setConfirmDisconnect(false)}>
                  {copy.cancel}
                </button>
                <button type="button" className={styles.confirmGo} onClick={onDisconnect}>
                  {copy.disconnect}
                </button>
              </div>
            </div>
          </div>
        ) : null}

      </div>
    </div>
  )
}

