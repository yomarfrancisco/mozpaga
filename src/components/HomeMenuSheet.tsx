'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import ActionSheet from '@/components/ActionSheet'
import { useHomeMenuSheet } from '@/store/useHomeMenuSheet'
import { useProfileEditSheet } from '@/store/useProfileEditSheet'
import { useUserProfileStore } from '@/store/userProfile'
import { USER_PLACEHOLDER_AVATAR } from '@/lib/avatarAssets'
import { formatPhoneDisplay } from '@/lib/phone/formatPhoneDisplay'
import { getFirebaseAuth } from '@/lib/firebase'
import { logout } from '@/lib/logout'
import styles from './HomeMenuSheet.module.css'

const DEVELOPER_DOCS_URL = 'https://docs.mozpaga.xyz'
const WHATSAPP_TEAM_URL = 'https://wa.me/27823306256'
const TELEGRAM_TEAM_URL = 'https://t.me/ygorOF'
const FLAG_MZ = '/assets/icons/flag-mz-menu.png'
const FLAG_ZA = '/assets/icons/flag-za-menu.png'
const G_LOGO = '/assets/core/Distressed_Charcoal_G_Logo.png'
const MENU_MS = 250

function ChevronIcon({ size = 14, className }: { size?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="#A1A1AA"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M9 5l7 7-7 7" />
    </svg>
  )
}

function ExternalIcon({ stroke = '#A1A1AA', size = 14 }: { stroke?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={stroke}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 17L17 7M9 7h8v8" />
    </svg>
  )
}

/** Grey exit icon — arrow leaving a door (93.3 / 93.4). */
function LogoutDoorIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden>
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

type PlaceholderKind = 'routes' | 'language' | null

/**
 * 93.3 — floating lilac card over home.
 * Overlay dims home; G logo + avatar→X stay above. Content matches 93.1.
 */
export default function HomeMenuSheet() {
  const { isOpen, close } = useHomeMenuSheet()
  const openProfileEdit = useProfileEditSheet((s) => s.open)
  const avatarUrl = useUserProfileStore((s) => s.profile.avatarUrl)
  const [phoneLabel, setPhoneLabel] = useState('')
  const [placeholder, setPlaceholder] = useState<PlaceholderKind>(null)
  const [mounted, setMounted] = useState(false)
  const [visible, setVisible] = useState(false)
  const [openClass, setOpenClass] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)

  const face = avatarUrl || USER_PLACEHOLDER_AVATAR

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const phone = getFirebaseAuth().currentUser?.phoneNumber || null
    setPhoneLabel(formatPhoneDisplay(phone) || 'Your number')
  }, [isOpen])

  // Mount → paint closed → open class (enter). Reverse on close.
  useEffect(() => {
    if (isOpen) {
      setVisible(true)
      setConfirmLogout(false)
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
      delete document.documentElement.dataset.homeMenu
    }, MENU_MS)
    return () => window.clearTimeout(t)
  }, [isOpen])

  useEffect(() => {
    if (!visible) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (confirmLogout) setConfirmLogout(false)
      else close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [visible, confirmLogout, close])

  const openExternal = (href: string) => {
    close()
    window.setTimeout(() => {
      window.open(href, '_blank', 'noopener,noreferrer')
    }, MENU_MS)
  }

  const openAccount = () => {
    close()
    window.setTimeout(() => openProfileEdit(), MENU_MS + 40)
  }

  const openRoutes = () => {
    close()
    window.setTimeout(() => setPlaceholder('routes'), MENU_MS + 40)
  }

  const openLanguage = () => {
    close()
    window.setTimeout(() => setPlaceholder('language'), MENU_MS + 40)
  }

  const confirmAndLogout = () => {
    setConfirmLogout(false)
    close()
    window.setTimeout(() => {
      void logout()
    }, MENU_MS)
  }

  if (!mounted) return null

  const menu = visible ? (
    <div className={styles.root} role="dialog" aria-modal="true" aria-label="Menu">
      <div className={styles.frame}>
        <button
          type="button"
          className={`${styles.overlay}${openClass ? ` ${styles.overlayOpen}` : ''}`}
          aria-label="Close menu"
          onClick={close}
        />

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
          <div className={styles.inner}>
            <button type="button" className={styles.youRow} onClick={openAccount} aria-label="Account">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={face} alt="" className={styles.youAvatar} />
              <div className={styles.youText}>
                <span className={styles.phone}>{phoneLabel}</span>
                <span className={styles.statusLine}>
                  <span className={styles.verified}>● Verified</span>
                </span>
              </div>
              <ChevronIcon size={15} className={styles.accountChevron} />
            </button>

            <div className={styles.navCard}>
              <button type="button" className={styles.row} onClick={openRoutes}>
                <span className={`${styles.tile} ${styles.tileRoutes}`} aria-hidden>
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 8h13M14 4l4 4-4 4" />
                    <path d="M20 16H7M10 12l-4 4 4 4" />
                  </svg>
                </span>
                <span className={styles.label}>Routes</span>
                <span className={styles.trailing}>
                  <span className={styles.flags}>
                    <Image src={FLAG_MZ} alt="" width={20} height={20} className={styles.flag} unoptimized />
                    <Image
                      src={FLAG_ZA}
                      alt=""
                      width={20}
                      height={20}
                      className={`${styles.flag} ${styles.flagOverlap}`}
                      unoptimized
                    />
                  </span>
                  <ChevronIcon size={14} />
                </span>
              </button>

              <button type="button" className={styles.row} onClick={openLanguage}>
                <span className={`${styles.tile} ${styles.tileLanguage}`} aria-hidden>
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="8.5" />
                    <path d="M3.5 12h17M12 3.5c2.6 2.7 2.6 14.3 0 17M12 3.5c-2.6 2.7-2.6 14.3 0 17" />
                  </svg>
                </span>
                <span className={styles.label}>Language</span>
                <span className={styles.trailing}>
                  English
                  <ChevronIcon size={14} />
                </span>
              </button>

              <button type="button" className={styles.row} onClick={() => openExternal(DEVELOPER_DOCS_URL)}>
                <span className={`${styles.tile} ${styles.tileDocs}`} aria-hidden>
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
                    <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
                  </svg>
                </span>
                <span className={styles.label}>Docs</span>
                <span className={styles.trailing}>
                  <ExternalIcon size={13} />
                </span>
              </button>
            </div>

            <div className={styles.contactRow}>
              <button
                type="button"
                className={styles.contact}
                onClick={() => openExternal(WHATSAPP_TEAM_URL)}
                aria-label="WhatsApp"
              >
                <div className={styles.contactTop}>
                  <span className={`${styles.contactIcon} ${styles.contactIconWa}`} aria-hidden>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" />
                      <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-1.8-1.8l.8-1-1-2z" />
                    </svg>
                  </span>
                  <ExternalIcon stroke="#18181B" size={13} />
                </div>
                <span className={styles.contactLabel}>WhatsApp</span>
              </button>

              <button
                type="button"
                className={`${styles.contact} ${styles.contactTelegram}`}
                onClick={() => openExternal(TELEGRAM_TEAM_URL)}
                aria-label="Telegram"
              >
                <div className={styles.contactTop}>
                  <span className={`${styles.contactIcon} ${styles.contactIconTg}`} aria-hidden>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 4L3 11l6 2 2 6 3-4 5 4z" />
                      <path d="M9 13l12-9" />
                    </svg>
                  </span>
                  <ExternalIcon stroke="#18181B" size={13} />
                </div>
                <span className={styles.contactLabel}>Telegram</span>
              </button>
            </div>
          </div>

          <div className={styles.footer}>
            <button
              type="button"
              className={styles.logoutBtn}
              aria-label="Log out"
              onClick={() => setConfirmLogout(true)}
            >
              <LogoutDoorIcon />
            </button>
            <span className={styles.license}>Licensed FSP 52815</span>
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

  return (
    <>
      {createPortal(menu, document.body)}

      <ActionSheet
        open={placeholder === 'routes'}
        onClose={() => setPlaceholder(null)}
        title="Routes"
        size="compact"
        chrome="close"
        className={styles.sheet}
      >
        <div className={styles.placeholderInner}>
          <h2 className={styles.placeholderTitle}>Routes</h2>
          <p className={styles.placeholderBody}>
            Mozambique ↔ South Africa is your current corridor. Full routes settings come next.
          </p>
        </div>
      </ActionSheet>

      <ActionSheet
        open={placeholder === 'language'}
        onClose={() => setPlaceholder(null)}
        title="Language"
        size="compact"
        chrome="close"
        className={styles.sheet}
      >
        <div className={styles.placeholderInner}>
          <h2 className={styles.placeholderTitle}>Language</h2>
          <p className={styles.placeholderBody}>English is selected. Language settings come next.</p>
        </div>
      </ActionSheet>
    </>
  )
}
