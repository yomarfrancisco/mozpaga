'use client'

import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { createPortal } from 'react-dom'
import styles from './DeskConfirmPill.module.css'

export type DeskConfirmPillProps = {
  message: string
  visible: boolean
  onHide?: () => void
  /** Auto-dismiss ms; default 2000. */
  durationMs?: number
}

/**
 * Shared dark confirmation pill (NIB copied, Proof saved, …).
 * Rises near the bottom of the viewport and fades after ~2s.
 */
export function DeskConfirmPill({
  message,
  visible,
  onHide,
  durationMs = 2000,
}: DeskConfirmPillProps) {
  const [mounted, setMounted] = useState(false)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!visible) {
      setExiting(false)
      return
    }
    setExiting(false)
    const hideAt = window.setTimeout(() => {
      setExiting(true)
    }, durationMs)
    const removeAt = window.setTimeout(() => {
      onHide?.()
      setExiting(false)
    }, durationMs + 280)
    return () => {
      window.clearTimeout(hideAt)
      window.clearTimeout(removeAt)
    }
  }, [visible, durationMs, onHide, message])

  if (!mounted || !visible) return null

  const node = (
    <div
      className={[styles.pill, exiting ? styles.pillExit : styles.pillEnter].join(' ')}
      role="status"
      aria-live="polite"
    >
      <span className={styles.check}>
        <Check size={14} strokeWidth={3} aria-hidden />
      </span>
      <span className={styles.text}>{message}</span>
    </div>
  )

  return createPortal(node, document.body)
}
