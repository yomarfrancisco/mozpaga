'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import styles from './AuthModal.module.css'

const LEAD = 'AI-native settlement infrastructure for licensed FX operators.'
const REST = "Dollars delivered where banks and stablecoins can't reach."
const MAX_LINES = 3

function countRenderedLines(el: HTMLElement): number {
  const range = document.createRange()
  range.selectNodeContents(el)
  const rects = Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0)
  if (rects.length === 0) return 0
  const tops: number[] = []
  for (const rect of rects) {
    if (!tops.some((top) => Math.abs(top - rect.top) < 2)) tops.push(rect.top)
  }
  return tops.length
}

function dmSansReady(el: HTMLElement): boolean {
  if (typeof document === 'undefined' || !document.fonts) return true
  const size = getComputedStyle(el).fontSize || '15px'
  return (
    document.fonts.check(`700 ${size} "DM Sans"`) &&
    document.fonts.check(`400 ${size} "DM Sans"`)
  )
}

export default function LandingSignupCopy() {
  const wrapRef = useRef<HTMLDivElement>(null)
  const measureRef = useRef<HTMLParagraphElement>(null)
  const [showRest, setShowRest] = useState(false)
  const [ready, setReady] = useState(false)

  useLayoutEffect(() => {
    const wrap = wrapRef.current
    const measureEl = measureRef.current
    if (!wrap || !measureEl) return

    let cancelled = false

    const apply = () => {
      if (cancelled || !measureRef.current) return
      const lines = countRenderedLines(measureRef.current)
      setShowRest(lines > 0 && lines <= MAX_LINES)
      if (dmSansReady(measureRef.current)) setReady(true)
    }

    apply()

    const fonts = document.fonts
    if (fonts) {
      const size = getComputedStyle(measureEl).fontSize || '15px'
      void Promise.all([
        fonts.load(`700 ${size} "DM Sans"`),
        fonts.load(`400 ${size} "DM Sans"`),
        fonts.ready,
      ]).then(() => {
        if (!cancelled) apply()
      })
    }

    const observer = new ResizeObserver(() => apply())
    observer.observe(wrap)
    observer.observe(measureEl)
    window.addEventListener('resize', apply)
    return () => {
      cancelled = true
      observer.disconnect()
      window.removeEventListener('resize', apply)
    }
  }, [])

  return (
    <div ref={wrapRef} className={styles.landingSignupCopyWrap}>
      <p
        ref={measureRef}
        className={clsx(styles.landingSignupCopy, styles.landingSignupCopyMeasure)}
        aria-hidden
      >
        <strong className={styles.landingSignupCopyLead}>{LEAD}</strong>
        <span className={styles.landingSignupCopyRest}> {REST}</span>
      </p>
      <p
        className={clsx(styles.landingSignupCopy, !ready && styles.landingSignupCopyPending)}
        data-copy-ready={ready ? 'true' : 'false'}
        data-copy-version={showRest ? 'full' : 'lead'}
      >
        <strong className={styles.landingSignupCopyLead}>{LEAD}</strong>
        {showRest ? <span className={styles.landingSignupCopyRest}> {REST}</span> : null}
      </p>
    </div>
  )
}
