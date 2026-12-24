'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { useNotificationStore } from '@/store/notifications'
import { mapTwilioCallableError, twilioVerifyOtpAndSignIn } from '@/lib/auth/twilioPhoneAuth'
import { useAuthStore } from '@/store/auth'
import { useHomeArrivalStore } from '@/store/homeArrival'
import { verifiedHoldMs } from '@/lib/deskSnap'
import styles from './AuthModal.module.css'

const OTP_LENGTH = 6
const RESEND_SECONDS = 45

type Props = {
  active: boolean
  keypadReady: boolean
  phoneDisplay: string
  phoneE164: string
  onChangeNumber: () => void
  onResend: () => Promise<void>
}

function digitsOnly(value: string) {
  return value.replace(/\D/g, '').slice(0, OTP_LENGTH)
}

function formatCountdown(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export default function SignupCodeStep({
  active,
  keypadReady,
  phoneDisplay,
  phoneE164,
  onChangeNumber,
  onResend,
}: Props) {
  const { pushNotification } = useNotificationStore()
  const inputRef = useRef<HTMLInputElement>(null)
  const verifyingRef = useRef(false)
  const resendStartedAt = useRef<number | null>(null)
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState(false)
  const [shake, setShake] = useState(false)
  const [error, setError] = useState(false)
  const [resendLeft, setResendLeft] = useState(RESEND_SECONDS)
  const [resending, setResending] = useState(false)

  const restartCountdown = () => {
    resendStartedAt.current = Date.now()
    setResendLeft(RESEND_SECONDS)
  }

  const focusInput = () => {
    const el = inputRef.current
    if (!el) return
    el.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    if (!active) {
      resendStartedAt.current = null
      return
    }
    setCode('')
    setVerifying(false)
    setVerified(false)
    verifyingRef.current = false
    setShake(false)
    setError(false)
    setResending(false)
    restartCountdown()
  }, [active])

  useEffect(() => {
    if (!active || !keypadReady) return
    const id = window.setTimeout(focusInput, 0)
    return () => window.clearTimeout(id)
  }, [active, keypadReady])

  useEffect(() => {
    if (!active) return
    const tick = () => {
      const start = resendStartedAt.current
      if (!start) return
      const elapsed = Math.floor((Date.now() - start) / 1000)
      setResendLeft(Math.max(0, RESEND_SECONDS - elapsed))
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => window.clearInterval(id)
  }, [active])

  useEffect(() => {
    if (!active) return
    const checkAutofill = () => {
      const el = inputRef.current
      if (!el) return
      const next = digitsOnly(el.value)
      if (next && next !== code) setCode(next)
    }
    checkAutofill()
    const timeoutId = window.setTimeout(checkAutofill, 120)
    const intervalId = window.setInterval(checkAutofill, 300)
    return () => {
      window.clearTimeout(timeoutId)
      window.clearInterval(intervalId)
    }
  }, [active, code])

  useEffect(() => {
    if (!active) return
    const credentials = (
      navigator as Navigator & {
        credentials?: {
          get: (opts: Record<string, unknown>) => Promise<{ code?: string } | null>
        }
      }
    ).credentials
    if (typeof credentials?.get !== 'function') return
    const abort = new AbortController()
    void credentials
      .get({ otp: { transport: ['sms'] }, signal: abort.signal })
      .then((cred) => {
        const next = digitsOnly(String(cred?.code || ''))
        if (next) setCode(next)
      })
      .catch(() => {})
    return () => abort.abort()
  }, [active])

  const applyCode = (next: string) => {
    const digits = digitsOnly(next)
    setCode(digits)
    if (digits.length > 0) setError(false)
  }

  const verify = async (value: string) => {
    if (verifyingRef.current || verified || value.length !== OTP_LENGTH || !phoneE164) return
    verifyingRef.current = true
    setVerifying(true)
    setError(false)
    const auth = useAuthStore.getState()
    auth.holdAuthSheetClose()
    try {
      await twilioVerifyOtpAndSignIn(phoneE164, value, { closeAuth: false })
      setVerifying(false)
      setVerified(true)
      inputRef.current?.blur()
      await new Promise<void>((resolve) => window.setTimeout(resolve, verifiedHoldMs()))
      const desktop = window.matchMedia('(min-width: 1200px)').matches
      if (!desktop) {
        useHomeArrivalStore.getState().beginSignupCover()
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        })
      }
      useAuthStore.getState().closeAllAuth('done')
    } catch {
      auth.releaseAuthSheetClose()
      verifyingRef.current = false
      setVerifying(false)
      setShake(true)
      setCode('')
      setError(true)
      window.setTimeout(() => setShake(false), 420)
      focusInput()
    }
  }

  useEffect(() => {
    if (!active || code.length !== OTP_LENGTH) return
    void verify(code)
    // verify is stable enough for this length trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, code])

  const handleResend = async () => {
    if (resendLeft > 0 || resending || verifying || verified) return
    setResending(true)
    try {
      await onResend()
      setCode('')
      setError(false)
      restartCountdown()
      focusInput()
    } catch (err: unknown) {
      pushNotification({
        kind: 'payment_failed',
        title: 'Failed to send SMS',
        body: mapTwilioCallableError(err),
        actor: { type: 'system' },
      })
    } finally {
      setResending(false)
    }
  }

  const showCaret = !verifying && !verified && code.length < OTP_LENGTH

  return (
    <>
      <h1 id="signup-otp-headline" className={styles.signupOtpHeadline}>
        Enter your
        <br />
        code.
      </h1>
      <p className={styles.signupOtpCopy}>
        <strong className={styles.signupOtpCopyLead}>
          {`Sent by SMS to ${phoneDisplay.trim()}.`}
        </strong>
        <button
          type="button"
          className={styles.signupOtpChange}
          onClick={onChangeNumber}
          disabled={verifying || verified}
        >
          Change number
        </button>
      </p>
      <div
        className={clsx(
          styles.signupOtpBoxes,
          shake && styles.signupOtpBoxesShake,
          verifying && !verified && styles.signupOtpBoxesVerifying,
          verified && styles.signupOtpBoxesVerified
        )}
      >
        {Array.from({ length: OTP_LENGTH }, (_, i) => {
          const filled = Boolean(code[i])
          const isActive = showCaret && i === code.length
          return (
            <div
              key={i}
              className={clsx(
                styles.signupOtpBox,
                filled && styles.signupOtpBoxFilled,
                isActive && styles.signupOtpBoxActive
              )}
              aria-hidden
            >
              {filled ? (
                <span className={styles.signupOtpDigit}>{code[i]}</span>
              ) : isActive ? (
                <span className={styles.signupOtpCaret} />
              ) : null}
            </div>
          )
        })}
        <input
          ref={inputRef}
          className={styles.signupOtpInput}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          name="one-time-code"
          pattern="[0-9]*"
          maxLength={OTP_LENGTH}
          value={code}
          readOnly={verifying || verified}
          tabIndex={active ? 0 : -1}
          aria-label="SMS verification code"
          aria-invalid={error}
          aria-describedby={error ? 'signup-otp-status' : 'signup-otp-resend'}
          onChange={(e) => applyCode(e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text')
            const next = digitsOnly(text)
            if (!next) return
            e.preventDefault()
            applyCode(next)
          }}
        />
      </div>
      {error ? (
        <p id="signup-otp-status" className={styles.signupOtpStatus} role="status">
          That code didn&apos;t work. Try again.
        </p>
      ) : (
        <p id="signup-otp-resend" className={styles.signupOtpStatus} role="status">
          {verified ? (
            'Verified'
          ) : resendLeft > 0 ? (
            `Resend code in ${formatCountdown(resendLeft)}`
          ) : (
            <button
              type="button"
              className={styles.signupOtpResend}
              onClick={() => void handleResend()}
              disabled={resending || verifying}
            >
              {resending ? 'Sending…' : 'Resend code'}
            </button>
          )}
        </p>
      )}
    </>
  )
}
