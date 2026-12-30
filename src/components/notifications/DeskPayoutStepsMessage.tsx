'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ActivityItem } from '@/store/activity'
import { DESK_TEAM } from '@/lib/desk/threadModel'
import { formatDeskBoardZar, parseDeskMoneyToken } from '@/lib/desk/deskMoneyFormat'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { getPayoutBanks } from '@/config/payoutBanks'
import { bankTileForBankName } from '@/lib/activity/bankTiles'
import { desk_savePayoutAccountAndPay } from '@/lib/transactions/clientFunctions'
import { useConnectivityStore } from '@/store/connectivity'
import { formatClockHm, parsePayoutReply } from '@/lib/notifications/singlePaymentPayout'
import { DeskTypingDots } from '@/components/notifications/DeskTypingDots'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import { deskScrollClearPx } from '@/lib/desk/deskScrollClear'
import styles from './DeskPayoutStepsMessage.module.css'

const STEP2_TYPING_MS = 700
const LIVE_DOTS_MS = 600

/** Whole payout amount for the CTA (87.13 — one confirm for the full order). */
function resolveZarAmount(item: ActivityItem): number {
  // The amount the server will pay now — the same figure as the card headline.
  // Never re-derive it from rounded display rows (Mt 10 000 ÷ 4.25 ≠ the real R2 350).
  if (typeof item.amount?.value === 'number' && item.amount.value > 0) {
    return Math.abs(item.amount.value)
  }
  const planTotal = item.routingPlan?.zarTotal
  if (typeof planTotal === 'number' && planTotal > 0) return planTotal

  const rows = item.deskLedgerRows || []
  const received = parseDeskMoneyToken(
    rows.find((row) => /^received$/i.test(row.label))?.value
  )
  const rate = parseDeskMoneyToken(rows.find((row) => /^rate$/i.test(row.label))?.value)
  if (received && received > 0 && rate && rate > 0) {
    return Math.round((received / rate) * 100) / 100
  }

  const fromRow = parseDeskMoneyToken(
    rows.find((row) => /liquid\s*zar/i.test(row.label))?.value
  )
  if (fromRow && fromRow > 0) return fromRow
  if (typeof item.amount?.value === 'number' && item.amount.value > 0) {
    return Math.abs(item.amount.value)
  }
  const fromPipe = parseDeskMoneyToken(
    item.deskPipes?.find((pipe) => pipe.tone === 'zar')?.title
  )
  return fromPipe && fromPipe > 0 ? fromPipe : 0
}

function looksLikeCompanyName(raw: string): boolean {
  const name = raw.trim()
  if (name.length < 3) return false
  return /\b(pty|ltd|limited|lda|inc|incorporated|cc|proprietary)\b/i.test(name)
}

function accountDigits(raw: string): string {
  return String(raw || '').replace(/\D/g, '')
}

function shortAccountLabel(bankName: string, account: string): string {
  const last4 = accountDigits(account).slice(-4)
  const bank = bankName.split(/\s+/)[0] || bankName
  return last4 ? `${bank} ··${last4}` : bank
}

function scrollPillUnderHeader(root: HTMLElement, smooth: boolean) {
  const feed = root.closest('[data-desk-feed]') as HTMLElement | null
  if (!feed) return
  const padT = deskScrollClearPx(feed)
  const feedTop = feed.getBoundingClientRect().top
  const rootTop = root.getBoundingClientRect().top
  const next = feed.scrollTop + (rootTop - feedTop) - padT
  feed.scrollTo({
    top: Math.max(0, next),
    behavior: smooth ? 'smooth' : 'auto',
  })
}

function isPayoutSaved(item: ActivityItem): boolean {
  return (
    Boolean(item.userReply) ||
    /^Payout account saved$/i.test(String(item.deskStatusChip || '')) ||
    Boolean(item.payoutBankTag)
  )
}

export function DeskPayoutStepsMessage({
  item,
  onReady,
  liveArrival = false,
  interactive = true,
  invoicePrefill = null,
  invoiceCopy = false,
}: {
  item: ActivityItem
  onReady?: () => void
  liveArrival?: boolean
  /** When false (account already saved), show the reply bubble only. */
  interactive?: boolean
  invoicePrefill?: { bankName: string; accountNumber: string; accountHolderName: string } | null
  invoiceCopy?: boolean
}) {
  const online = useConnectivityStore((s) => s.online)
  const agent = DESK_TEAM.sam
  const zarAmount = resolveZarAmount(item)
  const zarLabel = formatDeskBoardZar(zarAmount)
  const saBanks = useMemo(() => getPayoutBanks('South Africa'), [])

  const [bankName, setBankName] = useState(
    () =>
      invoicePrefill?.bankName ||
      saBanks.find((b) => /^absa$/i.test(b.name))?.name ||
      saBanks[0]?.name ||
      'Absa'
  )
  const [accountNumber, setAccountNumber] = useState(invoicePrefill?.accountNumber || '')
  const [accountHolderName, setAccountHolderName] = useState(invoicePrefill?.accountHolderName || '')
  const [held, setHeld] = useState(false)
  const [step, setStep] = useState<1 | 2>(1)
  const [phase, setPhase] = useState<'hidden' | 'typing' | 'card'>(() =>
    liveArrival && interactive ? 'typing' : 'card'
  )
  const [step2Phase, setStep2Phase] = useState<'idle' | 'typing' | 'card'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [holderError, setHolderError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const rootRef = useRef<HTMLElement | null>(null)
  const readySentRef = useRef(false)
  const arrivalScrolledRef = useRef(false)
  const step2ScrolledRef = useRef(false)
  const reduced = prefersReducedMotion()

  const bankTile = useMemo(() => bankTileForBankName(bankName), [bankName])
  const digits = accountDigits(accountNumber)
  const step1Valid = Boolean(bankName) && digits.length >= 6
  const step2Valid = accountHolderName.trim().length >= 2
  const replyLabel = shortAccountLabel(bankName, accountNumber)
  const saved = isPayoutSaved(item) || !interactive

  const markReady = useCallback(() => {
    if (readySentRef.current) return
    readySentRef.current = true
    onReady?.()
  }, [onReady])

  // Live arrival: standalone dots, then spring the step-1 card.
  useEffect(() => {
    if (!interactive || saved) {
      setPhase('card')
      markReady()
      return
    }
    if (!liveArrival) {
      setPhase('card')
      markReady()
      return
    }
    setPhase('typing')
    const t = window.setTimeout(() => {
      setPhase('card')
      markReady()
    }, reduced ? 220 : LIVE_DOTS_MS)
    return () => window.clearTimeout(t)
  }, [interactive, liveArrival, markReady, reduced, saved])

  // One-off scroll so the speaker pill sits under the header.
  useEffect(() => {
    if (!liveArrival || arrivalScrolledRef.current) return
    if (phase === 'hidden') return
    const root = rootRef.current
    if (!root) return
    arrivalScrolledRef.current = true
    const run = () => scrollPillUnderHeader(root, !reduced)
    requestAnimationFrame(() => {
      run()
      window.setTimeout(run, 80)
    })
  }, [liveArrival, phase, reduced])

  // After Continue: typing dots, then step 2 card + scroll.
  useEffect(() => {
    if (step !== 2 || step2Phase !== 'typing') return
    const t = window.setTimeout(() => {
      setStep2Phase('card')
    }, reduced ? 180 : STEP2_TYPING_MS)
    return () => window.clearTimeout(t)
  }, [step, step2Phase, reduced])

  useEffect(() => {
    if (step !== 2 || step2Phase !== 'card' || step2ScrolledRef.current) return
    const root = rootRef.current
    if (!root) return
    step2ScrolledRef.current = true
    const run = () => scrollPillUnderHeader(root, !reduced)
    requestAnimationFrame(() => {
      run()
      window.setTimeout(run, 80)
    })
  }, [step, step2Phase, reduced])

  const goStep2 = useCallback(() => {
    if (!step1Valid) return
    setError(null)
    setStep(2)
    setStep2Phase('typing')
    step2ScrolledRef.current = false
  }, [step1Valid])

  const goStep1 = useCallback(() => {
    setStep(1)
    setStep2Phase('idle')
    setHolderError(null)
    setError(null)
  }, [])

  const onPayOut = useCallback(async () => {
    if (saving || !step1Valid || !step2Valid) return
    setError(null)
    setHolderError(null)
    if (!looksLikeCompanyName(accountHolderName)) {
      setHolderError(invoiceCopy ? 'Must be a company name.' : 'Must be in your company’s name.')
      return
    }
    setSaving(true)
    try {
      const result = await desk_savePayoutAccountAndPay({
        bankName,
        accountHolderName: accountHolderName.trim(),
        accountNumber: digits,
        accountType: 'Business current',
        autoPayout: true,
      })
      if (result.held) {
        setHeld(true)
        return
      }
      if (!result.ok) {
        setError(
          result.skipped === 'invalid_fields'
            ? 'Check bank, account holder, and account number.'
            : `Could not pay out (${result.skipped || 'retry'}).`
        )
      }
    } catch (err) {
      const firebaseErr = err as { code?: string; message?: string }
      const raw = String(firebaseErr?.message || '').trim()
      const looksGeneric = !raw || /^internal$/i.test(raw) || /^functions\/internal$/i.test(raw)
      setError(
        looksGeneric
          ? 'Payout failed — try again in a moment.'
          : raw.replace(/^functions\//, '')
      )
    } finally {
      setSaving(false)
    }
  }, [
    accountHolderName,
    bankName,
    digits,
    saving,
    step1Valid,
    step2Valid,
    invoiceCopy,
  ])

  const showStep1Card = !saved && !held && phase === 'card' && step === 1
  const showStep2Typing = !saved && step === 2 && step2Phase === 'typing'
  const showStep2Card = !saved && step === 2 && step2Phase === 'card'
  const showUserBubble = !saved && step === 2
  const showEntryTyping = !saved && phase === 'typing'
  const skeletonPaused = !online || reduced
  // Saved answers (87.14 / 87.16): bank bubble + name bubble + Got it.
  const parsed = parsePayoutReply(item)
  const savedBankLabel =
    parsed.bankLabel ||
    shortAccountLabel(bankName, accountNumber) ||
    String(item.payoutBankTag || '').trim()
  const savedHolder =
    parsed.holderName ||
    accountHolderName.trim() ||
    ''
  const savedBankShort = (savedBankLabel.split(/\s+/)[0] || bankName.split(/\s+/)[0] || 'Bank').trim()
  const savedBankTile =
    bankTileForBankName(savedBankShort) || bankTileForBankName(bankName) || bankTile
  const gotItClock = formatClockHm(item.userRepliedAt || item.createdAt)
  // Keep amount on one line (board: non-breaking spaces / million form via formatDeskBoardZar).
  const gotItZar = zarLabel.replace(/ /g, '\u00a0')

  return (
    <article
      ref={rootRef}
      className={styles.message}
      data-desk-item-at={item.createdAt}
      data-routing-action={item.routingAction || 'liquid_now'}
      data-desk-speaker="sam"
    >
      {!saved ? (
        <div className={styles.pillRow}>
          <div className={styles.speakerPill}>
            <SpeakerAvatar agent="sam" size={32} shape="circle" priority />
            <span className={styles.speakerName}>{agent.name}</span>
          </div>
          <div className={styles.stepArrows} aria-label={`Step ${step} of 2`}>
            <button
              type="button"
              className={[styles.stepBtn, step === 2 ? styles.stepBtnActive : '']
                .filter(Boolean)
                .join(' ')}
              aria-label="Previous step"
              disabled={step === 1}
              onClick={goStep1}
            >
              <ChevronLeft size={16} strokeWidth={2.4} aria-hidden />
            </button>
            <button
              type="button"
              className={[
                styles.stepBtn,
                step === 1 && step1Valid ? styles.stepBtnActive : '',
              ]
                .filter(Boolean)
                .join(' ')}
              aria-label="Next step"
              disabled={step === 1 ? !step1Valid : true}
              onClick={() => {
                if (step === 1) goStep2()
              }}
            >
              <ChevronRight size={16} strokeWidth={2.4} aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {showEntryTyping ? (
        <div className={styles.typingSlot}>
          <DeskTypingDots paused={skeletonPaused} />
        </div>
      ) : null}

      {saved ? (
        <>
          <div className={[styles.userBubble, styles.userBubbleStatic, styles.userBubbleIn].join(' ')}>
            {savedBankTile ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className={styles.userBankLogo}
                src={savedBankTile.src}
                alt=""
                width={22}
                height={22}
                draggable={false}
              />
            ) : null}
            <span>{savedBankLabel}</span>
          </div>
          {savedHolder ? (
            <div className={[styles.userBubble, styles.userBubbleStatic, styles.userBubbleIn].join(' ')}>
              <span>{savedHolder}</span>
            </div>
          ) : null}
          <div className={styles.gotItCard}>
            <p className={styles.gotItText}>
              Got it. Paying out {gotItZar} to {savedBankShort}.
            </p>
            <p className={styles.gotItTime}>{gotItClock}</p>
          </div>
        </>
      ) : null}

      {showUserBubble ? (
        <button
          type="button"
          className={[styles.userBubble, styles.userBubbleIn].filter(Boolean).join(' ')}
          onClick={goStep1}
          aria-label="Edit bank and account"
        >
          {bankTile ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className={styles.userBankLogo}
              src={bankTile.src}
              alt=""
              width={22}
              height={22}
              draggable={false}
            />
          ) : null}
          <span>{replyLabel}</span>
        </button>
      ) : null}

      {showStep2Typing ? (
        <div className={styles.typingSlot}>
          <DeskTypingDots paused={skeletonPaused} />
        </div>
      ) : null}

      {showStep1Card ? (
        <div className={[styles.card, styles.cardVisible].join(' ')}>
          <h2 className={styles.question}>Where should we send your {zarLabel}?</h2>
          {invoiceCopy ? (
            <p className={styles.fieldLabel}>
              {invoicePrefill ? 'From your invoice. Change it if it’s different.' : 'We’ll check it before we pay.'}
            </p>
          ) : null}

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Bank</span>
            <div className={styles.bankTrigger} aria-hidden>
              {bankTile ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  className={styles.bankLogo}
                  src={bankTile.src}
                  alt=""
                  width={22}
                  height={22}
                  draggable={false}
                />
              ) : null}
              <span>{bankName}</span>
            </div>
            <select
              className={styles.bankSelect}
              value={bankName}
              aria-label="Bank"
              onChange={(e) => setBankName(e.target.value)}
            >
              {saBanks.map((bank) => (
                <option key={bank.name} value={bank.name}>
                  {bank.name}
                </option>
              ))}
            </select>
          </div>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Account</span>
            <input
              className={styles.fieldValue}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/[^\d\s]/g, ''))}
              inputMode="numeric"
              placeholder="Account number"
              autoComplete="off"
              aria-label="Account number"
            />
          </label>

          {error ? <p className={styles.error}>{error}</p> : null}

          <button
            type="button"
            className={styles.cta}
            disabled={!step1Valid}
            onClick={goStep2}
          >
            Continue
          </button>
        </div>
      ) : null}

      {showStep2Card ? (
        <div className={[styles.card, styles.cardVisible].join(' ')}>
          <h2 className={styles.question}>And the name on the account?</h2>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Name</span>
            <input
              className={styles.fieldValue}
              value={accountHolderName}
              onChange={(e) => {
                setAccountHolderName(e.target.value)
                if (holderError) setHolderError(null)
              }}
              placeholder="Name on the account"
              autoComplete="organization"
              aria-label="Name on the account"
            />
          </label>

          {holderError ? <p className={styles.error}>{holderError}</p> : null}
          {error ? <p className={styles.error}>{error}</p> : null}

          <button
            type="button"
            className={styles.cta}
            disabled={!step2Valid || saving}
            onClick={() => void onPayOut()}
          >
            {saving ? 'Paying out…' : `Pay out ${zarLabel}`}
          </button>
        </div>
      ) : null}

      {held ? (
        <div className={styles.card}>
          <h2 className={styles.question}>Got it. We’re checking the account first.</h2>
        </div>
      ) : null}
    </article>
  )
}
