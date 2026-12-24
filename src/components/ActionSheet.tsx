'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import ReactDOM from 'react-dom'
import { deskSnapMs, sheetDoneMs } from '@/lib/deskSnap'
import '@/styles/action-sheet.css'

type SheetSize = 'compact' | 'tall'
type SheetChrome = 'close' | 'grab'
type CloseMotion = 'default' | 'done'

type Props = {
  open: boolean
  title: string
  onClose: () => void
  onOverlayClick?: () => void
  onExited?: () => void
  children: React.ReactNode
  className?: string
  size?: SheetSize // default 'compact'
  ariaLabelledBy?: string
  /** close = X button (default); grab = top-centre drag bar (swipe / tap outside to dismiss). */
  chrome?: SheetChrome
  /** default = existing ease-out close; done = downward accelerate (signup → home). */
  closeMotion?: CloseMotion
}

/** Inline X so the close control never waits on clear.svg (76.7.1). */
function CloseXIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6.15015 7.56C6.05549 7.46612 6.00225 7.33832 6.00225 7.205C6.00225 7.07168 6.05549 6.94388 6.15015 6.85L6.85015 6.15C6.94403 6.05535 7.07183 6.0021 7.20515 6.0021C7.33847 6.0021 7.46627 6.05535 7.56015 6.15L12.0001 10.59L16.4401 6.15C16.534 6.05534 16.6618 6.0021 16.7951 6.0021C16.9285 6.0021 17.0563 6.05534 17.1501 6.15L17.8501 6.85C17.9448 6.94388 17.998 7.07168 17.998 7.205C17.998 7.33832 17.9448 7.46612 17.8501 7.56L13.4101 12L17.8501 16.44C17.9448 16.5339 17.998 16.6617 17.998 16.795C17.998 16.9283 17.9448 17.0561 17.8501 17.15L17.1501 17.85C17.0563 17.9447 16.9285 17.9979 16.7951 17.9979C16.6618 17.9979 16.534 17.9447 16.4401 17.85L12.0001 13.41L7.56015 17.85C7.46627 17.9447 7.33847 17.9979 7.20515 17.9979C7.07183 17.9979 6.94403 17.9447 6.85015 17.85L6.15015 17.15C6.05549 17.0561 6.00225 16.9283 6.00225 16.795C6.00225 16.6617 6.05549 16.5339 6.15015 16.44L10.5901 12L6.15015 7.56Z"
        fill="currentColor"
      />
    </svg>
  )
}

export default function ActionSheet({
  open,
  title,
  onClose,
  onOverlayClick,
  onExited,
  children,
  className,
  size = 'compact',
  ariaLabelledBy,
  chrome = 'close',
  closeMotion = 'default',
}: Props) {
  const sheetRef = useRef<HTMLDivElement>(null)
  const dragStartY = useRef<number | null>(null)
  const closeMotionRef = useRef<CloseMotion>(closeMotion)
  closeMotionRef.current = closeMotion
  const onExitedRef = useRef(onExited)
  onExitedRef.current = onExited
  const [dragY, setDragY] = useState(0)
  const [isClosing, setIsClosing] = useState(false)
  const [shouldRender, setShouldRender] = useState(false)
  const [closingMotion, setClosingMotion] = useState<CloseMotion>('default')

  // Open before paint so header/content is present on the first frame.
  // Closing still waits for the slide-down animation.
  useLayoutEffect(() => {
    if (open) {
      setShouldRender(true)
      setIsClosing(false)
    }
  }, [open])

  useEffect(() => {
    if (open || !shouldRender) return
    const motion = closeMotionRef.current
    setClosingMotion(motion)
    setIsClosing(true)
    const ms = motion === 'done' ? sheetDoneMs() : deskSnapMs() || 400
    const timer = setTimeout(() => {
      setShouldRender(false)
      setIsClosing(false)
      onExitedRef.current?.()
    }, ms)
    return () => clearTimeout(timer)
  }, [open, shouldRender])

  // lock background scroll while open
  useEffect(() => {
    if (!open && !isClosing) return

    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = prev
      document.documentElement.style.overflow = ''
    }
  }, [open, isClosing])

  // close on ESC
  useEffect(() => {
    if (!open) return

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // Proof sits above the desk. Esc closes the proof and leaves the pop-up open.
      if (document.querySelector('[aria-label="Proof of payment"]')) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  useEffect(() => {
    if (!open) {
      dragStartY.current = null
      setDragY(0)
    }
  }, [open])

  const onGrabTouchStart = (e: React.TouchEvent) => {
    if (chrome !== 'grab') return
    dragStartY.current = e.touches[0]?.clientY ?? null
  }

  const onGrabTouchMove = (e: React.TouchEvent) => {
    if (chrome !== 'grab' || dragStartY.current == null) return
    const y = e.touches[0]?.clientY ?? dragStartY.current
    setDragY(Math.max(0, y - dragStartY.current))
  }

  const onGrabTouchEnd = () => {
    if (chrome !== 'grab') return
    if (dragY > 96) onClose()
    dragStartY.current = null
    setDragY(0)
  }

  if (!shouldRender) return null

  const showTitle = Boolean(title && title.trim())
  const showClose = chrome === 'close'
  const showGrab = chrome === 'grab'

  return ReactDOM.createPortal(
    <div
      className={`as-root ${isClosing ? 'as-root-closing' : ''} ${isClosing && closingMotion === 'done' ? 'as-root-closing-done' : ''}`}
      aria-modal="true"
      role="dialog"
      aria-labelledby={ariaLabelledBy}
    >
      <button
        className="as-overlay"
        aria-label={onOverlayClick ? 'Sign in to continue' : 'Close'}
        onClick={onOverlayClick || onClose}
      />
      <div
        className={`as-sheet as-sheet-${size} ${className || ''} ${isClosing ? 'as-sheet-closing' : ''} ${isClosing && closingMotion === 'done' ? 'as-sheet-closing-done' : ''} ${showGrab ? 'as-sheet--grab' : ''}`}
        ref={sheetRef}
        style={dragY > 0 ? { transform: `translateX(-50%) translateY(${dragY}px)` } : undefined}
      >
        {showGrab ? (
          <div
            className="as-grab"
            onTouchStart={onGrabTouchStart}
            onTouchMove={onGrabTouchMove}
            onTouchEnd={onGrabTouchEnd}
            onTouchCancel={onGrabTouchEnd}
            aria-hidden
          >
            <span className="as-grab-bar" />
          </div>
        ) : null}
        {showTitle && (
          <div className="as-header">
            <h3 className="as-title">{title}</h3>
            {showClose ? (
              <button className="as-close" onClick={onClose} aria-label="Close">
                <CloseXIcon />
              </button>
            ) : null}
          </div>
        )}
        {!showTitle && showClose ? (
          <button className="as-close-only" onClick={onClose} aria-label="Close">
            <CloseXIcon />
          </button>
        ) : null}
        <div className="as-body">{children}</div>
      </div>
    </div>,
    document.body
  )
}
