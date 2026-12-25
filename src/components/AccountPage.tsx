'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { doc, getDoc, updateDoc } from 'firebase/firestore'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { uploadAvatar } from '@/lib/profile'
import { resizeImage } from '@/lib/imageResize'
import { USER_PLACEHOLDER_AVATAR } from '@/lib/avatarAssets'
import { logout } from '@/lib/logout'
import { profileCopy } from '@/lib/menu/profileCopy'
import {
  accountPhoneLines,
  joinedLabel,
  moneyStillInvested,
  paymentInProgress,
} from '@/lib/account/accountState'
import { useUserProfileStore } from '@/store/userProfile'
import { useActivityStore } from '@/store/activity'
import { useVaultStore } from '@/store/vault'
import type { AppLanguage } from '@/store/useAppLanguage'
import styles from './AccountPage.module.css'

const EMAIL_HREF = 'mailto:info@mozpaga.xyz'
const WHATSAPP_HREF = 'https://wa.me/27823306256'
const GITHUB_HREF = 'https://github.com/yomarfrancisco/mozpaga'
const DOCS_HREF = 'https://docs.mozpaga.xyz'
const MOTION_MS = 720
const VALID_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']

type Props = {
  wide: boolean
  active: boolean
  language: AppLanguage
  reducedMotion: boolean
  face: string
  headerRect: { left: number; top: number; width: number } | null
  closing: boolean
  onBack: () => void
  onClosed: () => void
  backIcon: React.ReactNode
}

type Fly = {
  left: number
  top: number
  size: number
  toLeft: number
  toTop: number
  toSize: number
  phase: 'press' | 'go' | 'home'
}

function headerAvatar(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-account-header-avatar]')
}

function PencilIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 20l1-4L16 5l3 3L8 19z" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function OutArrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M7 17L17 7M9 7h8v8" stroke="#A1A1AA" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function AccountPage({
  wide,
  active,
  language,
  reducedMotion,
  face,
  headerRect,
  closing,
  onBack,
  onClosed,
  backIcon,
}: Props) {
  const copy = profileCopy(language)
  const setProfile = useUserProfileStore((s) => s.setProfile)
  const items = useActivityStore((s) => s.items)
  const position = useVaultStore((s) => s.position)
  const vaultHydrated = useVaultStore((s) => s.hydrated)
  const fileRef = useRef<HTMLInputElement>(null)
  const identityFaceRef = useRef<HTMLImageElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLButtonElement>(null)
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [phase, setPhase] = useState<'in' | 'open' | 'out'>('in')
  const [fly, setFly] = useState<Fly | null>(null)
  const [hideIdentityFace, setHideIdentityFace] = useState(false)
  const [deleteAsk, setDeleteAsk] = useState(false)
  const [deleteNote, setDeleteNote] = useState<string | null>(null)
  const [pictureError, setPictureError] = useState<string | null>(null)

  const user = typeof window === 'undefined' ? null : getFirebaseAuth().currentUser
  const [phoneRaw, setPhoneRaw] = useState(user?.phoneNumber || '')
  const phone = accountPhoneLines(phoneRaw)
  const joined = joinedLabel(user?.metadata.creationTime, language)

  useEffect(() => {
    const current = getFirebaseAuth().currentUser
    if (current?.phoneNumber) {
      setPhoneRaw(current.phoneNumber)
      return
    }
    if (!current?.uid) return
    let cancelled = false
    void getDoc(doc(getFirestoreDb(), 'users', current.uid)).then((snap) => {
      if (cancelled) return
      const data = snap.data() || {}
      const next =
        (typeof data.phoneE164 === 'string' && data.phoneE164) ||
        (typeof data.phoneNumber === 'string' && data.phoneNumber) ||
        (typeof data.phone === 'string' && data.phone) ||
        ''
      if (next) setPhoneRaw(next)
    })
    return () => {
      cancelled = true
    }
  }, [active])
  const picture = face || USER_PLACEHOLDER_AVATAR

  useLayoutEffect(() => {
    if (!active) return
    if (reducedMotion) {
      setPhase('open')
      setFly(null)
      setHideIdentityFace(false)
      return
    }
    const live = headerAvatar()?.getBoundingClientRect()
    const from = live && live.width > 0 ? live : headerRect
    const to = identityFaceRef.current?.getBoundingClientRect()
    if (!from || !to) {
      setPhase('open')
      return
    }
    headerAvatar()?.style.setProperty('opacity', '0')
    setHideIdentityFace(true)
    setPhase('in')
    setFly({
      left: from.left,
      top: from.top,
      size: from.width,
      toLeft: to.left,
      toTop: to.top,
      toSize: to.width,
      phase: 'press',
    })
    const press = window.setTimeout(() => {
      setFly((current) => (current ? { ...current, phase: 'go' } : current))
    }, 90)
    const done = window.setTimeout(() => {
      setFly(null)
      setHideIdentityFace(false)
      setPhase('open')
    }, MOTION_MS)
    return () => {
      window.clearTimeout(press)
      window.clearTimeout(done)
    }
  }, [active, reducedMotion, headerRect])

  useEffect(() => {
    if (!closing) return
    setMenuOpen(false)
    if (reducedMotion) {
      headerAvatar()?.style.removeProperty('opacity')
      onClosed()
      return
    }
    const from = identityFaceRef.current?.getBoundingClientRect()
    const live = headerAvatar()?.getBoundingClientRect()
    const to = live && live.width > 0 ? live : headerRect
    setPhase('out')
    if (from && to) {
      setHideIdentityFace(true)
      headerAvatar()?.style.setProperty('opacity', '0')
      setFly({
        left: from.left,
        top: from.top,
        size: from.width,
        toLeft: to.left,
        toTop: to.top,
        toSize: to.width,
        phase: 'press',
      })
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setFly((current) => (current ? { ...current, phase: 'home' } : current))
        })
      })
    }
    const done = window.setTimeout(() => {
      headerAvatar()?.style.removeProperty('opacity')
      setFly(null)
      setHideIdentityFace(false)
      onClosed()
    }, MOTION_MS)
    return () => window.clearTimeout(done)
  }, [closing, reducedMotion, onClosed, headerRect])

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: MouseEvent) => {
      const target = event.target as Node
      if (menuRef.current?.contains(target)) return
      if ((target as HTMLElement).closest?.('[role="menu"]')) return
      setMenuOpen(false)
    }
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [menuOpen])

  const changePicture = async (file: File) => {
    setPictureError(null)
    if (file.size > 5 * 1024 * 1024) {
      setPictureError(copy.pictureTooLarge)
      return
    }
    if (!VALID_TYPES.includes(file.type)) {
      setPictureError(copy.pictureType)
      return
    }
    try {
      let next = file
      try {
        next = await resizeImage(file, { maxEdge: 1024 })
      } catch {
        next = file
      }
      const url = await uploadAvatar(next)
      setProfile({ avatarUrl: url })
      const uid = getFirebaseAuth().currentUser?.uid
      if (uid) {
        try {
          await updateDoc(doc(getFirestoreDb(), 'users', uid), { avatarUrl: url })
        } catch {
          // Local profile already updated; Firestore sync can retry on the next change.
        }
      }
    } catch {
      setPictureError(copy.pictureFailed)
    }
  }

  const askDelete = () => {
    const paying = paymentInProgress(items)
    const invested = vaultHydrated && moneyStillInvested(position)
    if (paying && invested) {
      setDeleteNote(copy.deleteBlockedBoth)
      setDeleteAsk(true)
      return
    }
    if (paying) {
      setDeleteNote(copy.deleteBlockedPayment)
      setDeleteAsk(true)
      return
    }
    if (invested) {
      setDeleteNote(copy.deleteBlockedInvested)
      setDeleteAsk(true)
      return
    }
    setDeleteNote(null)
    setDeleteAsk(true)
  }

  const confirmDelete = () => {
    if (deleteNote) {
      setDeleteAsk(false)
      return
    }
    setDeleteNote(copy.deleteNotOn)
    setDeleteAsk(true)
  }

  const motion = reducedMotion ? '' : phase === 'in' ? ` ${styles.enter}` : phase === 'out' ? ` ${styles.leave}` : ''
  const links = [
    { href: EMAIL_HREF, label: copy.emailUs, icon: 'email' as const, external: false },
    { href: WHATSAPP_HREF, label: copy.whatsappUs, icon: 'whatsapp' as const, external: true },
    { href: GITHUB_HREF, label: 'GitHub', icon: 'github' as const, external: true },
    { href: DOCS_HREF, label: copy.developerDocs, icon: 'docs' as const, external: true },
    { href: '/terms', label: copy.terms, icon: 'terms' as const, external: false },
    { href: '/privacy', label: copy.privacy, icon: 'privacy' as const, external: false },
  ]

  const identity = (
    <div className={`${styles.identity}${wide ? ` ${styles.identityWide}` : ''}${motion}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={picture} alt="" aria-hidden className={styles.identityBlur} />
      <div className={styles.identityShade} aria-hidden />
      <span className={styles.joined}>{joined}</span>
      <div className={styles.identityFoot}>
        <span className={`${styles.number}${reducedMotion ? '' : ` ${styles.numberIn}`}`}>
          {phone.top}
          {phone.bottom ? (
            <>
              <br />
              {phone.bottom}
            </>
          ) : null}
        </span>
        <span className={styles.faceWrap}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={identityFaceRef}
            src={picture}
            alt=""
            className={`${styles.identityFace}${hideIdentityFace ? ` ${styles.faceHidden}` : ''}`}
          />
          <button
            type="button"
            className={`${styles.pencil}${reducedMotion || phase === 'open' ? ` ${styles.pencilOn}` : ''}`}
            aria-label={copy.changePicture}
            onClick={() => fileRef.current?.click()}
          >
            <PencilIcon size={wide ? 22 : 14} />
          </button>
        </span>
      </div>
    </div>
  )

  const accounts = (
    <div className={`${styles.accounts}${motion} ${styles.rise1}`}>
      <span className={styles.accountsLabel}>{copy.accounts}</span>
      <div className={styles.accountList}>
        <div className={styles.accountRow}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={picture} alt="" className={styles.accountFace} />
          <span className={styles.accountPhone}>{phone.full}</span>
          <svg className={styles.tick} width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M5 12l5 5 9-10" stroke="#5E5E66" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
              <div className={styles.moreWrap} ref={menuRef}>
            <button
              ref={moreRef}
              type="button"
              className={styles.more}
              aria-label={copy.accountOptions}
              aria-expanded={menuOpen}
              onClick={() => {
                const rect = moreRef.current?.getBoundingClientRect()
                if (rect) setMenuPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right })
                setMenuOpen((open) => !open)
              }}
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="#18181B" aria-hidden>
                <circle cx="5" cy="12" r="2" />
                <circle cx="12" cy="12" r="2" />
                <circle cx="19" cy="12" r="2" />
              </svg>
            </button>
            {menuOpen && menuPos && typeof document !== 'undefined'
              ? createPortal(
                  <div
                    className={styles.menu}
                    role="menu"
                    style={{ top: menuPos.top, right: menuPos.right }}
                    onMouseDown={(event) => event.stopPropagation()}
                  >
                    <button
                      type="button"
                      className={styles.menuItem}
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        void logout()
                      }}
                    >
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
                        <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" stroke="#18181B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M9 16l-4-4 4-4M5 12h11" stroke="#18181B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      {copy.signOut}
                    </button>
                  </div>,
                  document.body
                )
              : null}
          </div>
        </div>
      </div>
    </div>
  )

  const linkGrid = (
    <div className={`${styles.links}${wide ? ` ${styles.linksWide}` : ''}`}>
      {links.map((link, index) => (
        <a
          key={link.href}
          href={link.href}
          className={`${styles.link}${motion} ${styles[`rise${Math.min(index + 2, 6)}`]}`}
          {...(link.external ? { target: '_blank', rel: 'noreferrer' } : {})}
        >
          <span className={styles.linkTop}>
            <LinkIcon name={link.icon} wide={wide} />
            <OutArrow />
          </span>
          <span className={styles.linkName}>{link.label}</span>
        </a>
      ))}
    </div>
  )

  const body = (
    <>
      {wide ? (
        <div className={styles.wideBody}>
          {identity}
          <div className={styles.wideRight}>
            {accounts}
            {linkGrid}
            <button type="button" className={`${styles.delete}${motion} ${styles.rise6}`} onClick={askDelete}>
              {copy.deleteAccount}
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.scroll}>
          {identity}
          {accounts}
          {linkGrid}
          <button type="button" className={`${styles.delete}${motion} ${styles.rise6}`} onClick={askDelete}>
            {copy.deleteAccount}
          </button>
        </div>
      )}
      {pictureError ? <p className={styles.note}>{pictureError}</p> : null}
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void changePicture(file)
        }}
      />
      {deleteAsk ? (
        <div className={styles.confirmBackdrop} role="presentation">
          <div className={styles.confirmCard} role="alertdialog" aria-labelledby="account-delete-title">
            <p id="account-delete-title" className={styles.confirmTitle}>
              {deleteNote || copy.deleteAsk}
            </p>
            <div className={styles.confirmActions}>
              <button type="button" className={styles.confirmCancel} onClick={() => setDeleteAsk(false)}>
                {deleteNote && deleteNote !== copy.deleteAsk ? copy.close : copy.cancel}
              </button>
              {deleteNote ? null : (
                <button type="button" className={styles.confirmGo} onClick={confirmDelete}>
                  {copy.deleteAccount}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )

  const flyer =
    fly && typeof document !== 'undefined'
      ? createPortal(
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={picture}
            alt=""
            className={`${styles.flyer}${fly.phase === 'press' ? ` ${styles.flyerPress}` : ''}${
              fly.phase === 'go' || fly.phase === 'home' ? ` ${styles.flyerGo}` : ''
            }`}
            style={
              fly.phase === 'go' || fly.phase === 'home'
                ? {
                    left: fly.toLeft,
                    top: fly.toTop,
                    width: fly.toSize,
                    height: fly.toSize,
                  }
                : { left: fly.left, top: fly.top, width: fly.size, height: fly.size }
            }
          />,
          document.body
        )
      : null

  if (wide) {
    return (
      <div className={styles.page}>
        {body}
        {flyer}
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.phoneHead}>
        <button type="button" className={styles.back} aria-label="Back" onClick={onBack}>
          {backIcon}
        </button>
        <h2 className={styles.title}>{copy.account}</h2>
      </div>
      {body}
      {flyer}
    </div>
  )
}

function LinkIcon({ name, wide }: { name: 'email' | 'whatsapp' | 'github' | 'docs' | 'terms' | 'privacy'; wide: boolean }) {
  const size = wide ? 26 : 24
  const stroke = { stroke: '#18181B', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  if (name === 'email') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M3 6h18v12H3z" {...stroke} />
        <path d="M3 7l9 6 9-6" {...stroke} />
      </svg>
    )
  }
  if (name === 'whatsapp') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M4 20l1.3-4.2A8 8 0 1 1 8.4 19z" {...stroke} />
        <path d="M9.3 8.5c-.6 2.8 3.2 6.7 6 6.2l.4-1.7-1.9-.9-.9.8c-.9-.4-1.5-1.1-1.9-1.9l.8-.9-.8-1.9z" {...stroke} />
      </svg>
    )
  }
  if (name === 'github') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M9 21v-3.5c-3.5 1-4.5-1.5-6-2M15 21v-3.6c0-1 .1-1.5-.5-2.1 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12 12 0 0 0-6.2 0C6.5 2.6 5.4 2.9 5.4 2.9a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.3c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21" {...stroke} />
      </svg>
    )
  }
  if (name === 'docs') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" {...stroke} />
        <path d="M4 5.5V21" {...stroke} />
      </svg>
    )
  }
  if (name === 'terms') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M7 3h7l5 5v13H7z" {...stroke} />
        <path d="M14 3v5h5M9 13h6M9 17h6" {...stroke} />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M7 11V8a5 5 0 0 1 10 0v3" {...stroke} />
      <rect x="5" y="11" width="14" height="10" rx="2" {...stroke} />
    </svg>
  )
}
