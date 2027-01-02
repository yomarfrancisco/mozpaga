'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { doc, onSnapshot, updateDoc } from 'firebase/firestore'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { uploadAvatar } from '@/lib/profile'
import { resizeImage } from '@/lib/imageResize'
import { USER_PLACEHOLDER_AVATAR } from '@/lib/avatarAssets'
import { logout } from '@/lib/logout'
import { profileCopy } from '@/lib/menu/profileCopy'
import {
  accountPhoneLines,
  isApprovedOperator,
  isCompanyApproved,
  lastDigits,
} from '@/lib/account/accountState'
import { isKycApproved } from '@/lib/restrictions'
import {
  confirmAccountFreshSms,
  createAccountApiKey,
  resendAccountKycLink,
  revokeAccountApiKey,
  saveAccountPayoutAccount,
  saveAccountProofPhone,
  sendAccountFreshSms,
} from '@/lib/account/accountClient'
import { getPayoutBanks } from '@/config/payoutBanks'
import { useUserProfileStore } from '@/store/userProfile'
import type { AppLanguage } from '@/store/useAppLanguage'
import styles from './AccountPage.module.css'

const EMAIL_HREF = 'mailto:info@mozpaga.xyz'
const WHATSAPP_HREF = 'https://wa.me/27823306256'
const DOCS_HREF = 'https://docs.mozpaga.xyz'
const OPEN_MS = 380
const CLOSE_MS = 300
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

type LiveAccount = {
  phone: string
  kycStatus: string | null
  kycSessionStatus: string | null
  companyName: string
  companyStatus: string | null
  proofSmsE164: string
  bankName: string
  accountLast4: string
  keyName: string
  keySuffix: string
  keyLive: boolean
  lastUsedAtMs: number | null
}

type Sheet = 'sms' | 'payout' | 'proof' | 'key' | 'created' | null
type Pending = 'payout' | 'proof' | 'key-create' | 'key-replace' | 'key-revoke' | null

function headerAvatar(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-account-header-avatar]')
}

function PencilIcon({ size, color = '#18181B' }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M4 20l1-4L16 5l3 3L8 19z" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PlusIcon({ size, color = '#18181B' }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 5v14M5 12h14" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

function CopyIcon({ size, color = '#18181B' }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="8" y="8" width="11" height="11" rx="2" stroke={color} strokeWidth="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" stroke={color} strokeWidth="2" />
    </svg>
  )
}

function TickIcon({ size, color = '#ffffff' }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M5 12l5 5 9-10" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function ReplaceIcon({ size, color = '#18181B' }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M17 2l4 4-4 4" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M3 11V9a4 4 0 0 1 4-4h14" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <path d="M7 22l-4-4 4-4" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M21 13v2a4 4 0 0 1-4 4H3" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function MenuIcon({ kind }: { kind: 'whatsapp' | 'email' | 'terms' | 'privacy' | 'proofs' | 'signout' }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: '#18181B',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  if (kind === 'whatsapp') {
    return (
      <svg {...common}>
        <path d="M4 20l1.3-4.2A8 8 0 1 1 8.4 19z" />
        <path d="M9.3 8.5c-.6 2.8 3.2 6.7 6 6.2l.4-1.7-1.9-.9-.9.8c-.9-.4-1.5-1.1-1.9-1.9l.8-.9-.8-1.9z" />
      </svg>
    )
  }
  if (kind === 'email') {
    return (
      <svg {...common}>
        <path d="M3 6h18v12H3z" />
        <path d="M3 7l9 6 9-6" />
      </svg>
    )
  }
  if (kind === 'terms') {
    return (
      <svg {...common}>
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M9 12h7M9 16h7" />
      </svg>
    )
  }
  if (kind === 'privacy') {
    return (
      <svg {...common}>
        <path d="M6 11h12v9H6z" />
        <path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3" />
      </svg>
    )
  }
  if (kind === 'proofs') {
    return (
      <svg {...common}>
        <path d="M5 4h10l4 4v12H5z" />
        <path d="M9 13l2 2 4-4" />
      </svg>
    )
  }
  return (
    <svg {...common}>
      <path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <path d="M9 16l-4-4 4-4M5 12h11" />
    </svg>
  )
}

function looksLikeCompanyName(raw: string): boolean {
  const name = raw.trim()
  if (name.length < 3) return false
  return /\b(pty|ltd|limited|lda|inc|incorporated|cc|proprietary)\b/i.test(name)
}

function readBank(data: Record<string, unknown> | undefined): { bankName: string; last4: string } {
  const banks = Array.isArray(data?.linkedBanks) ? (data!.linkedBanks as Array<Record<string, unknown>>) : []
  const hit = banks.find((bank) => bank.isDefault) || banks[0]
  if (hit) {
    return {
      bankName: String(hit.bankName || '').trim(),
      last4: lastDigits(String(hit.accountNumber || '')),
    }
  }
  return { bankName: '', last4: '' }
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
  const fileRef = useRef<HTMLInputElement>(null)
  const identityFaceRef = useRef<HTMLImageElement>(null)
  const identityBlurRef = useRef<HTMLImageElement>(null)
  const companyRef = useRef<HTMLSpanElement>(null)
  const tilesRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [phase, setPhase] = useState<'in' | 'open' | 'out'>('in')
  const [fly, setFly] = useState<Fly | null>(null)
  const [hideIdentityFace, setHideIdentityFace] = useState(false)
  const [pictureError, setPictureError] = useState<string | null>(null)
  const [pictureReady, setPictureReady] = useState(false)
  const [justCreatedKey, setJustCreatedKey] = useState<string | null>(null)
  const [keyCopied, setKeyCopied] = useState(false)
  const [sheet, setSheet] = useState<Sheet>(null)
  const [pending, setPending] = useState<Pending>(null)
  const [smsCode, setSmsCode] = useState('')
  const [sheetError, setSheetError] = useState<string | null>(null)
  const [sheetBusy, setSheetBusy] = useState(false)
  const [createdKey, setCreatedKey] = useState<string | null>(null)
  const [bankName, setBankName] = useState(getPayoutBanks('South Africa')[0]?.name || 'Absa')
  const [holder, setHolder] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [proofPhone, setProofPhone] = useState('')
  const [live, setLive] = useState<LiveAccount>({
    phone: '',
    kycStatus: null,
    kycSessionStatus: null,
    companyName: '',
    companyStatus: null,
    proofSmsE164: '',
    bankName: '',
    accountLast4: '',
    keyName: '',
    keySuffix: '',
    keyLive: false,
    lastUsedAtMs: null,
  })

  const picture = face || USER_PLACEHOLDER_AVATAR
  const approved = isApprovedOperator(live)
  const kycDone = isKycApproved(live.kycStatus, live.kycSessionStatus)
  const companyDone = isCompanyApproved(live.companyStatus, live.companyName)
  const phone = accountPhoneLines(live.phone)
  const proofLast4 = lastDigits(live.proofSmsE164 || live.phone)
  const title = approved ? live.companyName : phone.full

  useLayoutEffect(() => {
    const img = identityBlurRef.current
    setPictureReady(Boolean(img?.complete && img.naturalWidth > 0))
  }, [picture])

  useLayoutEffect(() => {
    const body = tilesRef.current?.closest<HTMLElement>('[data-account-phone-body]')
    if (body) body.scrollLeft = 0
    const identity = body?.querySelector<HTMLElement>('[data-account-identity]')
    if (identity) identity.scrollLeft = 0
    if (tilesRef.current && tilesRef.current.scrollLeft < 1) tilesRef.current.scrollLeft = 0
  }, [approved, wide, active, menuOpen])

  useEffect(() => {
    if (!active) return
    const uid = getFirebaseAuth().currentUser?.uid
    if (!uid) return
    const db = getFirestoreDb()
    const applyUser = (data: Record<string, unknown> | undefined) => {
      const authPhone = getFirebaseAuth().currentUser?.phoneNumber || ''
      const nextPhone =
        authPhone ||
        String(data?.phoneE164 || data?.phoneNumber || data?.phone || '')
      const bank = readBank(data)
      setLive((current) => ({
        ...current,
        phone: nextPhone,
        kycStatus: typeof data?.kycStatus === 'string' ? data.kycStatus : null,
        kycSessionStatus: typeof data?.kycSessionStatus === 'string' ? data.kycSessionStatus : null,
        companyName: typeof data?.companyName === 'string' ? data.companyName : '',
        companyStatus: typeof data?.companyStatus === 'string' ? data.companyStatus : null,
        proofSmsE164: typeof data?.proofSmsE164 === 'string' ? data.proofSmsE164 : '',
        bankName: bank.bankName || current.bankName,
        accountLast4: bank.last4 || current.accountLast4,
      }))
    }
    const unsubUser = onSnapshot(doc(db, 'users', uid), (snap) => applyUser(snap.data() as Record<string, unknown> | undefined))
    const unsubZar = onSnapshot(doc(db, 'users', uid, 'wallets', 'cashZAR'), (snap) => {
      const details = snap.data()?.firstPayoutDetails as Record<string, unknown> | undefined
      if (!details) return
      setLive((current) => ({
        ...current,
        bankName: current.bankName || String(details.bankName || ''),
        accountLast4: current.accountLast4 || lastDigits(String(details.accountNumber || '')),
      }))
    })
    const unsubAgent = onSnapshot(doc(db, 'users', uid, 'paga', 'agent'), (snap) => {
      const data = snap.data() || {}
      const status = String(data.status || '')
      setLive((current) => ({
        ...current,
        keyName: data.name == null ? '' : String(data.name),
        keySuffix: data.keySuffix == null ? '' : String(data.keySuffix),
        keyLive: status === 'active' && Boolean(data.keySuffix),
        lastUsedAtMs: data.lastActionAtMs == null ? null : Number(data.lastActionAtMs) || null,
      }))
    })
    return () => {
      unsubUser()
      unsubZar()
      unsubAgent()
    }
  }, [active])

  useLayoutEffect(() => {
    const el = companyRef.current
    if (!el) return
    const fit = () => {
      el.style.fontSize = ''
      const max = wide ? 72 : 38
      const min = wide ? 22 : 16
      let size = max
      el.style.fontSize = `${size}px`
      const maxH = Number.parseFloat(getComputedStyle(el).maxHeight) || el.clientHeight
      const words = (el.textContent || '').split(/\s+/).filter(Boolean)
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')
      const wordTooWide = () => {
        if (!ctx) return el.scrollWidth > el.clientWidth + 1
        const style = getComputedStyle(el)
        ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
        return words.some((word) => ctx.measureText(word).width > el.clientWidth + 1)
      }
      while (size > min && (el.scrollHeight > maxH + 1 || wordTooWide())) {
        size -= 1
        el.style.fontSize = `${size}px`
      }
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    if (el.parentElement) observer.observe(el.parentElement)
    window.addEventListener('resize', fit)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', fit)
    }
  }, [title, wide, approved])

  useLayoutEffect(() => {
    if (!active) return
    if (reducedMotion) {
      setPhase('open')
      setFly(null)
      setHideIdentityFace(false)
      return
    }
    const liveRect = headerAvatar()?.getBoundingClientRect()
    const from = liveRect && liveRect.width > 0 ? liveRect : headerRect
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
    }, 60)
    const done = window.setTimeout(() => {
      setFly(null)
      setHideIdentityFace(false)
      setPhase('open')
    }, OPEN_MS)
    return () => {
      window.clearTimeout(press)
      window.clearTimeout(done)
    }
  }, [active, reducedMotion, headerRect])

  useEffect(() => {
    if (!closing) return
    setMenuOpen(false)
    setSheet(null)
    if (reducedMotion) {
      headerAvatar()?.style.removeProperty('opacity')
      onClosed()
      return
    }
    const from = identityFaceRef.current?.getBoundingClientRect()
    const liveRect = headerAvatar()?.getBoundingClientRect()
    const to = liveRect && liveRect.width > 0 ? liveRect : headerRect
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
    }, CLOSE_MS)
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

  const startSensitive = async (next: Pending) => {
    setPending(next)
    setSheet('sms')
    setSmsCode('')
    setSheetError(null)
    const phoneE164 = getFirebaseAuth().currentUser?.phoneNumber || live.phone
    if (!phoneE164) {
      setSheetError(copy.pictureFailed)
      return
    }
    try {
      await sendAccountFreshSms(phoneE164)
    } catch (error) {
      setSheetError(error instanceof Error ? error.message : copy.pictureFailed)
    }
  }

  const confirmSms = async () => {
    setSheetBusy(true)
    setSheetError(null)
    try {
      await confirmAccountFreshSms(smsCode)
      if (pending === 'payout') setSheet('payout')
      else if (pending === 'proof') {
        setProofPhone(live.proofSmsE164 || live.phone)
        setSheet('proof')
      } else if (pending === 'key-create' || pending === 'key-replace') {
        const created = await createAccountApiKey()
        setCreatedKey(created.apiKey)
        setJustCreatedKey(created.apiKey)
        setKeyCopied(false)
        setSheet(null)
      } else if (pending === 'key-revoke') {
        await revokeAccountApiKey()
        setSheet(null)
      }
    } catch (error) {
      setSheetError(error instanceof Error ? error.message : copy.pictureFailed)
    } finally {
      setSheetBusy(false)
    }
  }

  const savePayout = async () => {
    setSheetBusy(true)
    setSheetError(null)
    if (!looksLikeCompanyName(holder)) {
      setSheetError(copy.companyNameRequired)
      setSheetBusy(false)
      return
    }
    try {
      await saveAccountPayoutAccount({ bankName, accountHolderName: holder, accountNumber })
      setSheet(null)
    } catch (error) {
      setSheetError(error instanceof Error ? error.message : copy.pictureFailed)
    } finally {
      setSheetBusy(false)
    }
  }

  const saveProof = async () => {
    setSheetBusy(true)
    setSheetError(null)
    try {
      await saveAccountProofPhone(proofPhone)
      setSheet(null)
    } catch (error) {
      setSheetError(error instanceof Error ? error.message : copy.pictureFailed)
    } finally {
      setSheetBusy(false)
    }
  }

  const motion = reducedMotion ? '' : phase === 'in' ? ` ${styles.enter}` : phase === 'out' ? ` ${styles.leave}` : ''

  const handleKeyTileTap = () => {
    if (justCreatedKey && !keyCopied) {
      void navigator.clipboard.writeText(justCreatedKey)
      setKeyCopied(true)
      window.setTimeout(() => {
        setJustCreatedKey(null)
        setKeyCopied(false)
      }, 2000)
    } else if (!justCreatedKey && !live.keyLive) {
      void startSensitive('key-create')
    } else if (!justCreatedKey) {
      setSheet('key')
    }
  }

  const getKeyTileState = (): 'none' | 'created' | 'copied' | 'live' => {
    if (justCreatedKey && keyCopied) return 'copied'
    if (justCreatedKey) return 'created'
    if (live.keyLive) return 'live'
    return 'none'
  }

  const getKeyAriaLabel = () => {
    const state = getKeyTileState()
    if (state === 'none') return copy.createApiKey
    if (state === 'created' || state === 'copied') return copy.copyApiKey
    return copy.replaceApiKey
  }

  type TileConfig = {
    key: string
    label: string
    value: string
    faded: boolean
    highlight?: boolean
    ariaLabel?: string
    actionIcon?: React.ReactNode
    actionLight?: boolean
    actionDark?: boolean
    onTap?: () => void
  }

  const tiles: TileConfig[] = (() => {
    if (!approved) {
      const identityHasAction = !kycDone
      const companyHasAction = false
      return [
        {
          key: 'identity',
          label: copy.identity,
          value: kycDone ? copy.verified : copy.checkYourSms,
          faded: false,
          actionIcon: identityHasAction ? <PencilIcon size={wide ? 16 : 14} /> : undefined,
          onTap: kycDone
            ? undefined
            : () => {
                void resendAccountKycLink().catch(() => undefined)
              },
        },
        {
          key: 'company',
          label: copy.company,
          value: companyDone ? copy.approved : copy.confirming,
          faded: false,
          actionIcon: companyHasAction ? <PencilIcon size={wide ? 16 : 14} /> : undefined,
        },
      ]
    }
    const keyState = getKeyTileState()
    const keyValue = (() => {
      if (keyState === 'copied') return copy.copied
      if (keyState === 'created') return `${copy.copyKey}\n··· ${live.keySuffix || justCreatedKey?.slice(-4) || ''}`
      if (keyState === 'live') return `${copy.apiLive}\n··· ${live.keySuffix}`
      return ''
    })()
    const keyIcon = (() => {
      const size = wide ? 16 : 14
      if (keyState === 'none') return <PlusIcon size={size} />
      if (keyState === 'created') return <CopyIcon size={size} color="#18181B" />
      if (keyState === 'copied') return <TickIcon size={size} color="#ffffff" />
      return <ReplaceIcon size={size} />
    })()
    return [
      {
        key: 'payout',
        label: copy.payOutTo,
        value: live.bankName ? `${live.bankName}\n··${live.accountLast4 || '····'}` : '—',
        faded: false,
        ariaLabel: copy.changePayoutAccount,
        actionIcon: <PencilIcon size={wide ? 16 : 14} />,
        onTap: () => void startSensitive('payout'),
      },
      {
        key: 'key',
        label: copy.apiKey,
        value: keyValue,
        faded: false,
        highlight: keyState === 'created',
        ariaLabel: getKeyAriaLabel(),
        actionIcon: keyIcon,
        actionLight: keyState === 'created',
        actionDark: keyState === 'copied',
        onTap: handleKeyTileTap,
      },
    ]
  })()

  const identity = (
    <div data-account-identity="" className={`${styles.identity}${wide ? ` ${styles.identityWide}` : ''}${motion}`}>
      <div className={styles.identityClip} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={identityBlurRef}
          src={picture}
          alt=""
          className={`${styles.identityBlur}${pictureReady ? ` ${styles.pictureOn}` : ''}`}
          onLoad={() => setPictureReady(true)}
        />
        <div className={styles.identityShade} />
      </div>
      <div className={`${styles.identityTop}${menuOpen ? ` ${styles.identityTopOpen}` : ''}`}>
        <span className={styles.status}>
          {approved ? (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
              <path d="M5 12l5 5 9-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
              <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="2.6" />
            </svg>
          )}
          {approved ? copy.approvedOperator : copy.notVerified}
        </span>
        <div className={styles.moreWrap} ref={menuRef}>
          <button
            type="button"
            className={styles.more}
            aria-label={copy.accountOptions}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="#18181B" aria-hidden>
              <circle cx="5" cy="12" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="19" cy="12" r="2" />
            </svg>
          </button>
          {menuOpen ? (
            <div className={styles.menu} role="menu" onMouseDown={(event) => event.stopPropagation()}>
              <a className={styles.menuItem} role="menuitem" href={WHATSAPP_HREF} target="_blank" rel="noreferrer">
                <MenuIcon kind="whatsapp" />
                {copy.whatsapp}
              </a>
              <a className={styles.menuItem} role="menuitem" href={EMAIL_HREF}>
                <MenuIcon kind="email" />
                {copy.email}
              </a>
              <a className={styles.menuItem} role="menuitem" href="/terms">
                <MenuIcon kind="terms" />
                {copy.termsShort}
              </a>
              <a className={styles.menuItem} role="menuitem" href="/privacy">
                <MenuIcon kind="privacy" />
                {copy.privacyShort}
              </a>
              <a className={styles.menuItem} role="menuitem" href="/proofs">
                <MenuIcon kind="proofs" />
                {copy.proofsShort}
              </a>
              <button
                type="button"
                className={styles.menuItem}
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  void logout()
                }}
              >
                <MenuIcon kind="signout" />
                {copy.signOut}
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <div className={styles.identityFoot}>
        <span className={`${styles.nameBlock}${reducedMotion ? '' : ` ${styles.numberIn}`}`}>
          <span ref={companyRef} className={`${styles.number}${approved ? '' : ` ${styles.phoneTitle}`}`}>
            {approved ? live.companyName : (
              <>
                {phone.top}
                {phone.bottom ? (
                  <>
                    <br />
                    {phone.bottom}
                  </>
                ) : null}
              </>
            )}
          </span>
          {approved ? <span className={styles.phoneLine}>{phone.full}</span> : null}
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

  const tileRow = (
    <div className={`${styles.tilesBlock}${wide ? ` ${styles.tilesWide}` : ''}`}>
      <div
        ref={tilesRef}
        className={`${styles.tiles}${wide ? ` ${styles.tilesGrid}` : ''}`}
      >
        {tiles.map((tile, index) => {
          const actionClass = `${styles.tileAction}${tile.actionLight ? ` ${styles.tileActionLight}` : ''}${tile.actionDark ? ` ${styles.tileActionDark}` : ''}`
          const body = (
            <>
              <span className={styles.tileLabel}>{tile.label}</span>
              <span className={styles.tileValue}>
                {tile.value.split('\n').map((line, lineIndex, lines) => (
                  <span key={`${tile.key}-${line}`}>
                    {line}
                    {lineIndex < lines.length - 1 ? <br /> : null}
                  </span>
                ))}
              </span>
              {tile.actionIcon ? (
                <span className={actionClass} aria-hidden>
                  {tile.actionIcon}
                </span>
              ) : null}
            </>
          )
          const className = `${styles.tile}${tile.faded ? ` ${styles.tileFaded}` : ''}${tile.highlight ? ` ${styles.tileHighlight}` : ''}${motion} ${styles[`rise${Math.min(index + 1, 4)}`]}`
          if (!tile.onTap || tile.faded) {
            return (
              <div key={tile.key} data-account-tile="" className={className}>
                {body}
              </div>
            )
          }
          return (
            <button key={tile.key} type="button" data-account-tile="" className={className} aria-label={tile.ariaLabel} onClick={tile.onTap}>
              {body}
            </button>
          )
        })}
      </div>
    </div>
  )

  const sheetNode =
    sheet && typeof document !== 'undefined'
      ? createPortal(
          <div className={styles.confirmBackdrop} role="presentation">
            <div className={styles.confirmCard} role="dialog">
              {sheet === 'sms' ? (
                <>
                  <p className={styles.confirmTitle}>{copy.freshSms}</p>
                  <input
                    className={styles.sheetInput}
                    value={smsCode}
                    onChange={(event) => setSmsCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                  />
                  <div className={styles.confirmActions}>
                    <button type="button" className={styles.confirmCancel} onClick={() => setSheet(null)}>
                      {copy.cancel}
                    </button>
                    <button type="button" className={styles.confirmGoDark} disabled={sheetBusy} onClick={() => void confirmSms()}>
                      {copy.confirmCode}
                    </button>
                  </div>
                </>
              ) : null}
              {sheet === 'payout' ? (
                <>
                  <p className={styles.confirmTitle}>{copy.payOutTo}</p>
                  <select className={styles.sheetInput} value={bankName} onChange={(event) => setBankName(event.target.value)}>
                    {getPayoutBanks('South Africa').map((bank) => (
                      <option key={bank.name} value={bank.name}>
                        {bank.name}
                      </option>
                    ))}
                  </select>
                  <input
                    className={styles.sheetInput}
                    value={holder}
                    onChange={(event) => setHolder(event.target.value)}
                    placeholder={copy.accountHolder}
                  />
                  <input
                    className={styles.sheetInput}
                    value={accountNumber}
                    onChange={(event) => setAccountNumber(event.target.value.replace(/[^\d\s]/g, ''))}
                    placeholder={copy.accountNumber}
                    inputMode="numeric"
                  />
                  <div className={styles.confirmActions}>
                    <button type="button" className={styles.confirmCancel} onClick={() => setSheet(null)}>
                      {copy.cancel}
                    </button>
                    <button type="button" className={styles.confirmGoDark} disabled={sheetBusy} onClick={() => void savePayout()}>
                      {copy.save}
                    </button>
                  </div>
                </>
              ) : null}
              {sheet === 'proof' ? (
                <>
                  <p className={styles.confirmTitle}>{copy.proofTo}</p>
                  <input
                    className={styles.sheetInput}
                    value={proofPhone}
                    onChange={(event) => setProofPhone(event.target.value)}
                    placeholder={copy.proofPhone}
                  />
                  <div className={styles.confirmActions}>
                    <button type="button" className={styles.confirmCancel} onClick={() => setSheet(null)}>
                      {copy.cancel}
                    </button>
                    <button type="button" className={styles.confirmGoDark} disabled={sheetBusy} onClick={() => void saveProof()}>
                      {copy.save}
                    </button>
                  </div>
                </>
              ) : null}
              {sheet === 'key' ? (
                <>
                  <p className={styles.confirmTitle}>{copy.apiKey}</p>
                  {live.keyLive ? (
                    <div className={styles.keyMeta}>
                      <span>
                        {copy.keyName}: {live.keyName || 'PAGA'}
                      </span>
                      <span>
                        {copy.lastUsed}:{' '}
                        {live.lastUsedAtMs ? new Date(live.lastUsedAtMs).toLocaleString(language === 'pt' ? 'pt-PT' : 'en-GB') : copy.neverUsed}
                      </span>
                      <a href={DOCS_HREF} target="_blank" rel="noreferrer">
                        {copy.docsLink}
                      </a>
                    </div>
                  ) : (
                    <a href={DOCS_HREF} target="_blank" rel="noreferrer">
                      {copy.docsLink}
                    </a>
                  )}
                  <div className={styles.confirmActions}>
                    <button type="button" className={styles.confirmCancel} onClick={() => setSheet(null)}>
                      {copy.close}
                    </button>
                    {live.keyLive ? (
                      <>
                        <button type="button" className={styles.confirmGoDark} onClick={() => void startSensitive('key-replace')}>
                          {copy.replaceKey}
                        </button>
                        <button type="button" className={styles.confirmGo} onClick={() => void startSensitive('key-revoke')}>
                          {copy.revokeKey}
                        </button>
                      </>
                    ) : (
                      <button type="button" className={styles.confirmGoDark} onClick={() => void startSensitive('key-create')}>
                        {copy.apiCreate}
                      </button>
                    )}
                  </div>
                </>
              ) : null}
              {sheet === 'created' && createdKey ? (
                <>
                  <p className={styles.confirmTitle}>{copy.keyOnce}</p>
                  <code className={styles.fullKey}>{createdKey}</code>
                  <div className={styles.confirmActions}>
                    <button
                      type="button"
                      className={styles.confirmCancel}
                      onClick={() => {
                        void navigator.clipboard.writeText(createdKey)
                      }}
                    >
                      {copy.copyKey}
                    </button>
                    <button
                      type="button"
                      className={styles.confirmGoDark}
                      onClick={() => {
                        setCreatedKey(null)
                        setSheet(null)
                      }}
                    >
                      {copy.close}
                    </button>
                  </div>
                </>
              ) : null}
              {sheetError ? <p className={styles.note}>{sheetError}</p> : null}
            </div>
          </div>,
          document.body
        )
      : null

  const flyer =
    fly && typeof document !== 'undefined'
      ? createPortal(
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={picture}
            alt=""
            className={`${styles.flyer}${fly.phase === 'press' ? ` ${styles.flyerPress}` : ''}${
              fly.phase === 'go' ? ` ${styles.flyerGo}` : ''
            }${fly.phase === 'home' ? ` ${styles.flyerBack}` : ''}`}
            style={
              fly.phase === 'go' || fly.phase === 'home'
                ? { left: fly.toLeft, top: fly.toTop, width: fly.toSize, height: fly.toSize }
                : { left: fly.left, top: fly.top, width: fly.size, height: fly.size }
            }
          />,
          document.body
        )
      : null

  const body = (
    <>
      {wide ? (
        <div className={styles.wideBody}>
          {identity}
          {tileRow}
        </div>
      ) : (
        <div className={styles.phoneBody} data-account-phone-body="">
          {identity}
          {tileRow}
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
      {sheetNode}
    </>
  )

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
