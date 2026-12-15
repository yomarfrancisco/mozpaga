'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import clsx from 'clsx'
import { prefersReducedMotion } from '@/lib/deskSnap'
import styles from './DeskMark.module.css'

export type DeskMarkMotion = 'idle' | 'waiting' | 'money'

/**
 * Desk mark from desk-mark.svg — body uses currentColor; eyes use --desk-mark-eye
 * so they read as cut-outs against the colour behind the mark.
 *
 * Geometry is the supplied 48×48 SVG. Resting head pose is the SVG attribute
 * rotate(-12 24 27). Tilt animation pivots at the same point via CSS
 * transform-box: view-box; transform-origin: 24px 27px.
 */
export function DeskMark({
  size = 50,
  className,
  /** Idle blink / waiting tilt / money light. Money wins at the call site. */
  motion = 'idle',
  /** Colour behind the mark (lilac on home/active, white on idle header). */
  eye = '#AB9FF2',
}: {
  size?: number
  className?: string
  motion?: DeskMarkMotion
  eye?: string
}) {
  const rootRef = useRef<SVGSVGElement>(null)
  const [paused, setPaused] = useState(false)
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    setReduced(prefersReducedMotion())
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMq = () => setReduced(mq.matches)
    mq.addEventListener('change', onMq)
    return () => mq.removeEventListener('change', onMq)
  }, [])

  useEffect(() => {
    const node = rootRef.current
    if (!node) return

    let visible = true
    let pageVisible = document.visibilityState !== 'hidden'

    const sync = () => {
      setPaused(!visible || !pageVisible)
    }

    const onVisibility = () => {
      pageVisible = document.visibilityState !== 'hidden'
      sync()
    }
    document.addEventListener('visibilitychange', onVisibility)

    let obs: IntersectionObserver | null = null
    if (typeof IntersectionObserver !== 'undefined') {
      obs = new IntersectionObserver(
        (entries) => {
          visible = entries.some((e) => e.isIntersecting)
          sync()
        },
        { root: null, threshold: 0.05 }
      )
      obs.observe(node)
    }

    sync()
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      obs?.disconnect()
    }
  }, [])

  // Waiting uses CSS rotate around (24,27). Idle/money keep the SVG attribute pivot.
  const headTransform = motion === 'waiting' ? undefined : 'rotate(-12 24 27)'

  return (
    <svg
      ref={rootRef}
      className={clsx(styles.root, className)}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="currentColor"
      aria-hidden
      data-motion={motion}
      data-paused={paused ? '' : undefined}
      data-reduced={reduced ? '' : undefined}
      style={
        {
          ['--desk-mark-eye' as string]: eye,
          overflow: 'visible',
        } as CSSProperties
      }
    >
      {/* Desk mark. Body uses currentColor. Eyes use --desk-mark-eye. */}
      <path
        id="lamp-light"
        className={styles.light}
        d="M12 27H36L44 44H4Z"
        fill="currentColor"
      />
      <g id="lamp-stand" fill="currentColor">
        <rect x="21" y="25" width="6" height="13" />
        <rect x="12" y="36" width="24" height="6.5" rx="3.25" />
      </g>
      {/* Head pivots around (24,27). Resting pose is rotate(-12). */}
      <g id="lamp-head" className={styles.head} transform={headTransform}>
        <path
          fill="currentColor"
          d="M18.5 7H29.5Q32 7 32.9 9.4L38.6 23.2Q40 27 36 27H12Q8 27 9.4 23.2L15.1 9.4Q16 7 18.5 7Z"
        />
        <g
          id="lamp-eyes"
          className={styles.eyes}
          fill="var(--desk-mark-eye, #AB9FF2)"
        >
          <ellipse className={styles.eye} cx="21.6" cy="18.5" rx="2.2" ry="2.9" />
          <ellipse className={styles.eye} cx="29.2" cy="18.5" rx="2.2" ry="2.9" />
        </g>
      </g>
    </svg>
  )
}
