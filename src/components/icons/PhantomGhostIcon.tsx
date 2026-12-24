'use client'

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import clsx from 'clsx'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { useMarkMotionPaused } from '@/hooks/useMarkMotionPaused'
import styles from './PhantomGhostIcon.module.css'

const GHOST_BODY =
  'M133.12 200.08c-12.94 19.82-34.61 44.9-63.46 44.9-13.63 0-26.74-5.61-26.74-30 0-62.09 84.78-158.22 163.44-158.22 44.75 0 62.58 31.05 62.58 66.31 0 45.26-29.36 97-58.56 97-9.26 0-13.8-5.08-13.8-13.15q0-3.16 1.04-6.84c-9.96 17.01-29.2 32.8-47.2 32.8-13.1 0-19.75-8.25-19.75-19.82 0-4.21.87-8.6 2.45-12.98'

const GHOST_EYE_LEFT =
  'M200.88 121.84c0 10.28-6.06 15.42-12.85 15.42-6.88 0-12.84-5.14-12.84-15.41s5.96-15.42 12.84-15.42c6.78 0 12.85 5.14 12.85 15.41'

const GHOST_EYE_RIGHT =
  'M239.4 121.84c0 10.28-6.06 15.42-12.84 15.42-6.88 0-12.84-5.14-12.84-15.41s5.96-15.42 12.84-15.42c6.78 0 12.84 5.14 12.84 15.41'

/** Phantom ghost mark. Eyes are mask holes so they always show the colour behind. */
export function PhantomGhostIcon({
  className,
  width = 30,
  /** Home switch only: blink, and float when the vault is in focus. */
  animate = false,
  float = false,
}: {
  className?: string
  /** Optical width inside the header control (~30px). */
  width?: number
  animate?: boolean
  float?: boolean
}) {
  const rawId = useId()
  const maskId = `ghost-eyes-${rawId.replace(/:/g, '')}`
  const rootRef = useRef<SVGSVGElement>(null)
  const paused = useMarkMotionPaused(rootRef)
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    setReduced(prefersReducedMotion())
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMq = () => setReduced(mq.matches)
    mq.addEventListener('change', onMq)
    return () => mq.removeEventListener('change', onMq)
  }, [])

  // Cropped ghost aspect ≈ 92 × 84 (viewBox below).
  const height = Math.round((width * 84) / 92)
  const liftPx = width * (1 / 40)

  return (
    <svg
      ref={rootRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="18 22 92 84"
      width={width}
      height={height}
      className={clsx(styles.root, className)}
      aria-hidden
      focusable="false"
      data-animate={animate ? '' : undefined}
      data-float={animate && float ? '' : undefined}
      data-paused={paused ? '' : undefined}
      data-reduced={reduced ? '' : undefined}
      style={{ ['--ghost-lift' as string]: `${liftPx}px` } as CSSProperties}
    >
      {/*
        Official app-icon ghost (309 grid), scaled into the 128 grid.
        Body is solid; eyes are mask holes so the colour behind always shows,
        including while the lilac thumb slides.
      */}
      <g transform="scale(0.414239482)">
        <defs>
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="309"
            height="309"
          >
            <rect x="0" y="0" width="309" height="309" fill="#fff" />
            <g>
              <path className={styles.eye} d={GHOST_EYE_LEFT} fill="#000" />
              <path className={styles.eye} d={GHOST_EYE_RIGHT} fill="#000" />
            </g>
          </mask>
        </defs>
        <path fill="currentColor" d={GHOST_BODY} mask={`url(#${maskId})`} />
      </g>
    </svg>
  )
}
