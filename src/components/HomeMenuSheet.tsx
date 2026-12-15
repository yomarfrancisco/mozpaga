'use client'

import { useEffect, useState } from 'react'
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

function ChevronIcon() {
  return (
    <svg
      className={styles.accountChevron}
      width="14"
      height="14"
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

function ExternalIcon({ stroke = '#A1A1AA' }: { stroke?: string }) {
  return (
    <svg
      width="14"
      height="14"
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

type PlaceholderKind = 'routes' | 'language' | null

/**
 * 93.1 — menu opened from the home avatar.
 * Lilac desk sheet: You / Routes / Language / Docs / WhatsApp · Telegram / Log out.
 */
export default function HomeMenuSheet() {
  const { isOpen, close } = useHomeMenuSheet()
  const openProfileEdit = useProfileEditSheet((s) => s.open)
  const avatarUrl = useUserProfileStore((s) => s.profile.avatarUrl)
  const [phoneLabel, setPhoneLabel] = useState('')
  const [placeholder, setPlaceholder] = useState<PlaceholderKind>(null)

  useEffect(() => {
    if (!isOpen) return
    const phone = getFirebaseAuth().currentUser?.phoneNumber || null
    setPhoneLabel(formatPhoneDisplay(phone) || 'Your number')
  }, [isOpen])

  const face = avatarUrl || USER_PLACEHOLDER_AVATAR

  const openExternal = (href: string) => {
    close()
    window.setTimeout(() => {
      window.open(href, '_blank', 'noopener,noreferrer')
    }, 180)
  }

  const openAccount = () => {
    close()
    window.setTimeout(() => openProfileEdit(), 220)
  }

  const openRoutes = () => {
    close()
    window.setTimeout(() => setPlaceholder('routes'), 220)
  }

  const openLanguage = () => {
    close()
    window.setTimeout(() => setPlaceholder('language'), 220)
  }

  const handleLogout = () => {
    close()
    window.setTimeout(() => {
      void logout()
    }, 180)
  }

  return (
    <>
      <ActionSheet
        open={isOpen}
        onClose={close}
        title=""
        size="tall"
        chrome="close"
        className={`${styles.sheet} financialInboxSheet inboxTallSheet`}
      >
        <div className={styles.inner}>
          <button type="button" className={styles.youRow} onClick={openAccount} aria-label="Account">
            {/* eslint-disable-next-line @next/next/no-img-element -- profile photo; circle crop */}
            <img src={face} alt="" className={styles.youAvatar} />
            <div className={styles.youText}>
              <span className={styles.phone}>{phoneLabel}</span>
              <span className={styles.statusLine}>
                <span className={styles.verified}>● Verified</span>
                <span aria-hidden>·</span>
                <span>Account</span>
                <ChevronIcon />
              </span>
            </div>
          </button>

          <div className={styles.card}>
            <button type="button" className={styles.row} onClick={openRoutes}>
              <span className={`${styles.tile} ${styles.tileRoutes}`} aria-hidden>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 8h13M14 4l4 4-4 4" />
                  <path d="M20 16H7M10 12l-4 4 4 4" />
                </svg>
              </span>
              <span className={styles.label}>Routes</span>
              <span className={styles.trailing}>
                <span className={styles.flags}>
                  <Image src={FLAG_MZ} alt="" width={22} height={22} className={styles.flag} unoptimized />
                  <Image
                    src={FLAG_ZA}
                    alt=""
                    width={22}
                    height={22}
                    className={`${styles.flag} ${styles.flagOverlap}`}
                    unoptimized
                  />
                </span>
                <ChevronIcon />
              </span>
            </button>

            <button type="button" className={styles.row} onClick={openLanguage}>
              <span className={`${styles.tile} ${styles.tileLanguage}`} aria-hidden>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="8.5" />
                  <path d="M3.5 12h17M12 3.5c2.6 2.7 2.6 14.3 0 17M12 3.5c-2.6 2.7-2.6 14.3 0 17" />
                </svg>
              </span>
              <span className={styles.label}>Language</span>
              <span className={styles.trailing}>
                English
                <ChevronIcon />
              </span>
            </button>

            <button type="button" className={styles.row} onClick={() => openExternal(DEVELOPER_DOCS_URL)}>
              <span className={`${styles.tile} ${styles.tileDocs}`} aria-hidden>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
                  <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
                </svg>
              </span>
              <span className={styles.label}>Docs</span>
              <span className={styles.trailing}>
                <ExternalIcon />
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
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" />
                    <path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-1.8-1.8l.8-1-1-2z" />
                  </svg>
                </span>
                <ExternalIcon stroke="#18181B" />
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
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 4L3 11l6 2 2 6 3-4 5 4z" />
                    <path d="M9 13l12-9" />
                  </svg>
                </span>
                <ExternalIcon stroke="#18181B" />
              </div>
              <span className={styles.contactLabel}>Telegram</span>
            </button>
          </div>

          <div className={styles.footer}>
            <button type="button" className={styles.logout} onClick={handleLogout}>
              Log out
            </button>
            <span className={styles.license}>Licensed FSP 52815</span>
          </div>
        </div>
      </ActionSheet>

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
