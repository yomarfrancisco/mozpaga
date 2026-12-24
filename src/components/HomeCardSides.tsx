'use client'

import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import CardStack, { type CardStackHandle, type CardType } from '@/components/CardStack'
import type { FxRates } from '@/lib/exchangeRates/useFxRates'
import { useNotificationsStore } from '@/state/notifications'
import { useAuthStore } from '@/store/auth'
import { useDeskChromeStore, type HomeSide } from '@/store/deskChrome'
import '@/styles/home-card-sides.css'

/**
 * Desktop only: in-column peek reserve for soft edge dissolve.
 * Phone uses full-width panes (peek lives in the content pad → screen edge) so
 * card 1 and card 2 share the same resting left edge.
 */
const PEEK_PX = 22
/** Matches CSS desktop home breakpoint (`min-width: 1024px`). */
const DESKTOP_MIN_PX = 1024
/** Desktop-native home: both stacks, one in focus. Below this the phone layout stays. */
const WIDE_DESKTOP_MIN_PX = 1200
/** Trackpad swipe: travel before the side commits. */
const WHEEL_COMMIT_PX = 48
/** Ignore leftover trackpad inertia after a commit. */
const WHEEL_IDLE_MS = 180
/** Snap when dragged past ~⅓ of the travel distance. */
const SNAP_RATIO = 1 / 3
/** Quick flick threshold (px / ms). */
const FLICK_VX = 0.55
/** Finger swipe settle — matches `.is-settling` (320ms). */
const SETTLE_MS_SWIPE = 340
/** FAB double-tap settle — matches `.is-settling-fab` (500ms). */
const SETTLE_MS_FAB = 520
/** Vertical elastic: ~⅓ finger travel, hard cap either way. */
const PULL_Y_MAX_PX = 50
/** Unauth showcase: a few points of give, then sign-up — no real travel. */
const SHOWCASE_PULL_MAX_PX = 8
/** Vertical / showcase spring-back — matches `.is-y-settling` (~300ms + slight overshoot). */
const SETTLE_MS_Y = 300

/** Soft resistance: ≈ dy/3 near 0, asymptotes to ±PULL_Y_MAX_PX. */
function elasticPullY(dy: number) {
  return PULL_Y_MAX_PX * Math.tanh(dy / (PULL_Y_MAX_PX * 3))
}

/** Tiny acknowledgement pull for the unauthenticated still showcase. */
function showcasePull(delta: number) {
  return SHOWCASE_PULL_MAX_PX * Math.tanh(delta / (SHOWCASE_PULL_MAX_PX * 2))
}

type HomeCardSidesProps = {
  onTopCardChange?: (cardType: CardType) => void
  flipControllerRef?: React.MutableRefObject<{ pause: () => void; resume: () => void } | null>
  aiCycleControllerRef?: React.MutableRefObject<{ pause: () => void; resume: () => void } | null>
  onCardClick?: () => void
  onCreditSurprise?: (amountZAR: number) => void
  onApyPillClick?: (cardType: CardType, amount: number) => void
  fxRates?: FxRates | null
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

const HomeCardSides = forwardRef<CardStackHandle, HomeCardSidesProps>(function HomeCardSides(
  {
    onTopCardChange,
    flipControllerRef,
    aiCycleControllerRef,
    onCardClick,
    onCreditSurprise,
    onApyPillClick,
    fxRates,
  },
  ref
) {
  const authReady = useAuthStore((s) => s.authReady)
  const isAuthed = useAuthStore((s) => s.isAuthed)
  const openAuthEntrySignup = useAuthStore((s) => s.openAuthEntrySignup)
  /** Confirmed logged-out home: still showcase — any interaction opens sign-up. */
  const showcase = authReady && !isAuthed

  const homeSide = useDeskChromeStore((s) => s.homeSide)
  const homeSideMotion = useDeskChromeStore((s) => s.homeSideMotion)
  const setHomeSide = useDeskChromeStore((s) => s.setHomeSide)
  const setHomeSideMotion = useDeskChromeStore((s) => s.setHomeSideMotion)
  const setHomeSideProgress = useDeskChromeStore((s) => s.setHomeSideProgress)
  const hydrateHomeSide = useDeskChromeStore((s) => s.hydrateHomeSide)
  const resetToDesk = useDeskChromeStore((s) => s.resetToDesk)

  const viewportRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  /** Live stack box height (margin-top + back-card bottom) — keeps dots at 24pt. */
  const [viewportH, setViewportH] = useState(0)
  /** Desktop keeps in-column peek; phone panes are full width (see PEEK_PX). */
  const [isDesktop, setIsDesktop] = useState(false)
  /** From 1200px both stacks stay put. Arrows and the waiting card only change focus. */
  const [isWideDesktop, setIsWideDesktop] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)
  const [dragPx, setDragPx] = useState(0)
  const [dragY, setDragY] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [settling, setSettling] = useState(false)
  const [ySettling, setYSettling] = useState(false)

  const dragPxRef = useRef(0)
  const dragYRef = useRef(0)
  const homeSideRef = useRef(homeSide)
  homeSideRef.current = homeSide
  const homeSideMotionRef = useRef(homeSideMotion)
  homeSideMotionRef.current = homeSideMotion
  const sendTopRef = useRef<CardType>('mzn')
  const fundTopRef = useRef<CardType>('earn')
  const onTopCardChangeRef = useRef(onTopCardChange)
  onTopCardChangeRef.current = onTopCardChange
  const ySettleTimerRef = useRef<number | null>(null)

  const pointerIdRef = useRef<number | null>(null)
  const startXRef = useRef(0)
  const startYRef = useRef(0)
  const axisRef = useRef<'undecided' | 'x' | 'y'>('undecided')
  const lastSampleRef = useRef<{ x: number; t: number }>({ x: 0, t: 0 })
  const velocityRef = useRef(0)
  const showcaseOpenedRef = useRef(false)
  const showcaseRef = useRef(showcase)
  showcaseRef.current = showcase
  const isWideDesktopRef = useRef(isWideDesktop)
  isWideDesktopRef.current = isWideDesktop
  const reduceMotionRef = useRef(reduceMotion)
  reduceMotionRef.current = reduceMotion
  const progressAnimRef = useRef<number | null>(null)
  const wheelAccRef = useRef(0)
  const wheelLockRef = useRef(false)
  const wheelIdleTimerRef = useRef<number | null>(null)
  const skipSideAnimRef = useRef(true)
  const settleOwnsProgressRef = useRef(false)

  const clearYSettleTimer = useCallback(() => {
    if (ySettleTimerRef.current != null) {
      window.clearTimeout(ySettleTimerRef.current)
      ySettleTimerRef.current = null
    }
  }, [])

  const springYHome = useCallback(() => {
    clearYSettleTimer()
    setYSettling(true)
    dragYRef.current = 0
    setDragY(0)
    ySettleTimerRef.current = window.setTimeout(() => {
      setYSettling(false)
      ySettleTimerRef.current = null
    }, SETTLE_MS_Y)
  }, [clearYSettleTimer])

  useEffect(() => () => clearYSettleTimer(), [clearYSettleTimer])

  useEffect(() => {
    // Desktop home opens on send. Phone keeps the last side.
    if (window.matchMedia(`(min-width: ${WIDE_DESKTOP_MIN_PX}px)`).matches) {
      resetToDesk()
      return
    }
    hydrateHomeSide()
  }, [hydrateHomeSide, resetToDesk])

  // Keep page top-card in sync when switching sides (inactive stack stops reporting).
  useEffect(() => {
    onTopCardChangeRef.current?.(
      homeSide === 'fund' ? fundTopRef.current : sendTopRef.current
    )
    const motion = homeSideMotionRef.current
    setSettling(true)
    const settleMs = motion === 'fab' ? SETTLE_MS_FAB : SETTLE_MS_SWIPE
    const t = window.setTimeout(() => {
      setSettling(false)
      if (motion === 'fab') setHomeSideMotion('swipe')
    }, settleMs)
    return () => window.clearTimeout(t)
  }, [homeSide, setHomeSideMotion])

  useLayoutEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const measureWidth = () => setWidth(el.clientWidth)
    measureWidth()
    const ro = new ResizeObserver(measureWidth)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${DESKTOP_MIN_PX}px)`)
    const sync = () => setIsDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const mq = window.matchMedia(`(min-width: ${WIDE_DESKTOP_MIN_PX}px)`)
    const sync = () => setIsWideDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReduceMotion(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  // Measure the active stack so marker margin is always 24pt under the back card
  // (never a guessed visible-count that leaves empty room under 2-card stacks).
  useLayoutEffect(() => {
    const root = viewportRef.current
    if (!root) return

    const measureHeight = () => {
      const stacks = root.querySelectorAll<HTMLElement>('.stack')
      const wide = window.matchMedia(`(min-width: ${WIDE_DESKTOP_MIN_PX}px)`).matches
      const active = homeSideRef.current === 'fund' ? stacks[1] : stacks[0]
      const nodes = wide ? Array.from(stacks) : [active ?? stacks[0]].filter(Boolean)
      if (!nodes.length) return
      let next = 0
      for (const el of nodes) {
        if (!el) continue
        const stackH = el.offsetHeight
        const marginTop = parseFloat(getComputedStyle(el).marginTop) || 0
        next = Math.max(next, Math.ceil(stackH + marginTop))
      }
      setViewportH((prev) => (prev === next ? prev : next))
    }

    measureHeight()
    const ro = new ResizeObserver(measureHeight)
    root.querySelectorAll('.stack').forEach((node) => ro.observe(node))
    // Stacks mount async — re-measure when panes change.
    const mo = new MutationObserver(measureHeight)
    mo.observe(root, { childList: true, subtree: true })
    return () => {
      ro.disconnect()
      mo.disconnect()
    }
  }, [homeSide, width, isWideDesktop])

  // Desktop 1024–1199: reserve PEEK_PX so the sibling dissolves inside the column.
  // Phone: full-width panes + stride so every card shares card 1’s left edge;
  // the sibling peeks through the content pad to the real screen edge.
  // From 1200px both stacks stay in place; focus changes size and strength, not order.
  const peekReserve = isWideDesktop ? 0 : isDesktop ? PEEK_PX : 0
  const paneW = width > 0 ? Math.max(1, width - peekReserve) : 0
  const stride =
    width > 0 ? Math.max(1, isWideDesktop ? width : width - (isDesktop ? 2 * PEEK_PX : 0)) : 0
  const baseTx = homeSide === 'fund' ? -stride : 0
  const tx = isWideDesktop ? 0 : baseTx + dragPx

  const progress = isWideDesktop
    ? homeSide === 'fund'
      ? 1
      : 0
    : stride > 0
      ? clamp(-tx / stride, 0, 1)
      : homeSide === 'fund'
        ? 1
        : 0

  useLayoutEffect(() => {
    // Drag writes live progress so the thumb stays with the card.
    // Settle owns progress until the focus change finishes, otherwise the thumb jumps ahead.
    if (dragging) {
      setHomeSideProgress(progress)
      return
    }
    if (settleOwnsProgressRef.current || progressAnimRef.current != null) return
    if (settling && isWideDesktopRef.current) return
    setHomeSideProgress(isWideDesktop ? (homeSide === 'fund' ? 1 : 0) : progress)
  }, [dragging, homeSide, isWideDesktop, progress, setHomeSideProgress, settling])

  const stopProgressAnim = useCallback(() => {
    if (progressAnimRef.current != null) {
      window.cancelAnimationFrame(progressAnimRef.current)
      progressAnimRef.current = null
    }
  }, [])

  const animateWideProgress = useCallback(
    (from: number, target: number) => {
      stopProgressAnim()
      setHomeSideProgress(from)
      if (reduceMotionRef.current || Math.abs(from - target) < 0.001) {
        setHomeSideProgress(target)
        return
      }
      const started = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - started) / SETTLE_MS_SWIPE)
        const eased = 1 - Math.pow(1 - t, 3)
        setHomeSideProgress(from + (target - from) * eased)
        if (t < 1) {
          progressAnimRef.current = window.requestAnimationFrame(tick)
        } else {
          progressAnimRef.current = null
          setHomeSideProgress(target)
        }
      }
      progressAnimRef.current = window.requestAnimationFrame(tick)
    },
    [setHomeSideProgress, stopProgressAnim]
  )

  const settleTo = useCallback(
    (side: HomeSide) => {
      const w = viewportRef.current?.clientWidth ?? width
      const wide = isWideDesktopRef.current
      const strideNow = Math.max(1, wide ? w : stride)
      const fromSide = homeSideRef.current === 'fund' ? 1 : 0
      const liveProgress = clamp(fromSide - dragPxRef.current / strideNow, 0, 1)
      setDragPx(0)
      dragPxRef.current = 0
      dragYRef.current = 0
      setDragY(0)
      setDragging(false)
      setYSettling(false)
      clearYSettleTimer()
      const instant = reduceMotionRef.current
      setSettling(!instant)
      if (side !== homeSideRef.current) settleOwnsProgressRef.current = true
      setHomeSide(side, 'swipe')
      if (wide) animateWideProgress(liveProgress, side === 'fund' ? 1 : 0)
      if (!instant) window.setTimeout(() => setSettling(false), SETTLE_MS_SWIPE)
    },
    [animateWideProgress, clearYSettleTimer, setHomeSide, stride, width]
  )

  const finishDrag = useCallback(() => {
    const side = homeSideRef.current
    const offset = dragPxRef.current
    const w = viewportRef.current?.clientWidth ?? width
    const wide = window.matchMedia(`(min-width: ${WIDE_DESKTOP_MIN_PX}px)`).matches
    const desktop = window.matchMedia(`(min-width: ${DESKTOP_MIN_PX}px)`).matches
    const strideNow = Math.max(1, wide ? w : w - (desktop ? 2 * PEEK_PX : 0))
    // Position on the Send→Fund axis after this drag (0 = send, 1 = fund).
    const from = side === 'fund' ? 1 : 0
    const nextProgress = clamp(from - offset / strideNow, 0, 1)
    const vx = velocityRef.current

    let target: HomeSide = side
    if (vx <= -FLICK_VX) target = 'fund'
    else if (vx >= FLICK_VX) target = 'send'
    else if (side === 'send' && nextProgress >= SNAP_RATIO) target = 'fund'
    else if (side === 'fund' && nextProgress <= 1 - SNAP_RATIO) target = 'send'
    else target = nextProgress >= 0.5 ? 'fund' : 'send'

    settleTo(target)
  }, [settleTo, width])

  const capturePointer = (pointerId: number) => {
    try {
      viewportRef.current?.setPointerCapture(pointerId)
    } catch {
      // ignore
    }
  }

  const releasePointer = (pointerId: number) => {
    try {
      viewportRef.current?.releasePointerCapture(pointerId)
    } catch {
      // ignore
    }
  }

  const openShowcaseSignup = useCallback(() => {
    if (!showcaseRef.current) return
    openAuthEntrySignup()
  }, [openAuthEntrySignup])

  /** Acknowledge a showcase drag with a few points of give, then open sign-up. */
  const acknowledgeShowcaseDrag = useCallback(
    (axis: 'x' | 'y', dx: number, dy: number) => {
      if (showcaseOpenedRef.current) return
      showcaseOpenedRef.current = true
      setDragging(true)
      if (axis === 'x') {
        const next = showcasePull(dx)
        dragPxRef.current = next
        setDragPx(next)
      } else {
        const next = showcasePull(dy)
        dragYRef.current = next
        setDragY(next)
      }
      openShowcaseSignup()
      // Spring back on the next frame so the tiny give is visible.
      window.requestAnimationFrame(() => {
        setDragging(false)
        springYHome()
        dragPxRef.current = 0
        setDragPx(0)
      })
    },
    [openShowcaseSignup, springYHome]
  )

  const onPointerDown = (e: React.PointerEvent) => {
    if (isWideDesktopRef.current) return
    if (e.button !== 0 && e.pointerType === 'mouse') return
    pointerIdRef.current = e.pointerId
    startXRef.current = e.clientX
    startYRef.current = e.clientY
    axisRef.current = 'undecided'
    velocityRef.current = 0
    showcaseOpenedRef.current = false
    lastSampleRef.current = { x: e.clientX, t: e.timeStamp }
    setSettling(false)
    clearYSettleTimer()
    setYSettling(false)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (pointerIdRef.current !== e.pointerId) return
    const dx = e.clientX - startXRef.current
    const dy = e.clientY - startYRef.current

    if (axisRef.current === 'undecided') {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      // Lock to one axis once the direction is clear — diagonal can't scroll the stack.
      if (Math.abs(dx) > Math.abs(dy) * 1.15) {
        axisRef.current = 'x'
        capturePointer(e.pointerId)
        if (showcaseRef.current && !isWideDesktopRef.current) {
          e.preventDefault()
          acknowledgeShowcaseDrag('x', dx, dy)
          return
        }
        setDragging(true)
      } else if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        axisRef.current = 'y'
        capturePointer(e.pointerId)
        if (showcaseRef.current && !isWideDesktopRef.current) {
          e.preventDefault()
          acknowledgeShowcaseDrag('y', dx, dy)
          return
        }
        setDragging(true)
      } else {
        return
      }
    }

    if (showcaseRef.current && !isWideDesktopRef.current) {
      // Already opened on axis lock — no further travel.
      e.preventDefault()
      return
    }

    if (axisRef.current === 'y') {
      e.preventDefault()
      const next = elasticPullY(dy)
      dragYRef.current = next
      setDragY(next)
      return
    }

    if (axisRef.current !== 'x') return
    e.preventDefault()

    const side = homeSideRef.current
    const w = viewportRef.current?.clientWidth ?? width
    const wide = window.matchMedia(`(min-width: ${WIDE_DESKTOP_MIN_PX}px)`).matches
    const desktop = window.matchMedia(`(min-width: ${DESKTOP_MIN_PX}px)`).matches
    const strideNow = Math.max(1, wide ? w : w - (desktop ? 2 * PEEK_PX : 0))
    // Rubber-band past ends lightly.
    let next = dx
    if (side === 'send') {
      next = clamp(dx, -strideNow * 1.08, strideNow * 0.12)
    } else {
      next = clamp(dx, -strideNow * 0.12, strideNow * 1.08)
    }
    dragPxRef.current = next
    setDragPx(next)

    const dt = Math.max(1, e.timeStamp - lastSampleRef.current.t)
    velocityRef.current = (e.clientX - lastSampleRef.current.x) / dt
    lastSampleRef.current = { x: e.clientX, t: e.timeStamp }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (pointerIdRef.current !== e.pointerId) return
    const axis = axisRef.current
    pointerIdRef.current = null
    axisRef.current = 'undecided'
    releasePointer(e.pointerId)

    if (showcaseRef.current && !isWideDesktopRef.current) {
      setDragging(false)
      // Tap (no axis lock yet) or drag already acknowledged — always open sign-up.
      if (!showcaseOpenedRef.current) openShowcaseSignup()
      showcaseOpenedRef.current = false
      dragPxRef.current = 0
      setDragPx(0)
      if (dragYRef.current !== 0) springYHome()
      else {
        dragYRef.current = 0
        setDragY(0)
      }
      return
    }

    if (axis === 'x') {
      finishDrag()
      return
    }
    if (axis === 'y') {
      setDragging(false)
      springYHome()
      return
    }
    setDragging(false)
    setDragPx(0)
    dragPxRef.current = 0
  }

  const onPointerCancel = (e: React.PointerEvent) => {
    if (pointerIdRef.current !== e.pointerId) return
    const axis = axisRef.current
    pointerIdRef.current = null
    axisRef.current = 'undecided'
    releasePointer(e.pointerId)
    showcaseOpenedRef.current = false
    if (showcaseRef.current && !isWideDesktopRef.current) {
      setDragging(false)
      dragPxRef.current = 0
      setDragPx(0)
      springYHome()
      return
    }
    if (axis === 'y') {
      setDragging(false)
      springYHome()
      return
    }
    settleTo(homeSideRef.current)
  }

  const goSide = (side: HomeSide) => {
    // Desktop: choosing the waiting stack only changes focus. Phone showcase still opens sign-up.
    if (showcase && !isWideDesktop) {
      openShowcaseSignup()
      return
    }
    if (side === homeSide && !dragging) return
    settleTo(side)
  }
  const goSideRef = useRef(goSide)
  goSideRef.current = goSide

  // Popup lamp/ghost writes homeSide. Slide the card behind and keep the icon in step.
  useLayoutEffect(() => {
    if (skipSideAnimRef.current) {
      skipSideAnimRef.current = false
      return
    }
    if (settleOwnsProgressRef.current) {
      settleOwnsProgressRef.current = false
      return
    }
    if (!isWideDesktopRef.current || dragging) return
    const target = homeSide === 'fund' ? 1 : 0
    const from = homeSide === 'fund' ? 0 : 1
    animateWideProgress(from, target)
  }, [homeSide, dragging, animateWideProgress])

  useEffect(() => () => stopProgressAnim(), [stopProgressAnim])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isWideDesktopRef.current) return
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target
      if (target instanceof HTMLElement) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
          return
        }
      }
      if (useNotificationsStore.getState().isNotificationsOpen) return
      if (document.querySelector('[aria-modal="true"]')) return
      event.preventDefault()
      goSideRef.current(event.key === 'ArrowRight' ? 'fund' : 'send')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    const el = viewportRef.current?.parentElement ?? viewportRef.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      if (!isWideDesktopRef.current) return
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      if (showcaseRef.current && !isWideDesktopRef.current) {
        openShowcaseSignup()
        return
      }
      if (wheelIdleTimerRef.current != null) window.clearTimeout(wheelIdleTimerRef.current)
      wheelIdleTimerRef.current = window.setTimeout(() => {
        wheelAccRef.current = 0
        wheelLockRef.current = false
        wheelIdleTimerRef.current = null
      }, WHEEL_IDLE_MS)
      if (wheelLockRef.current) return
      wheelAccRef.current += event.deltaX
      if (wheelAccRef.current >= WHEEL_COMMIT_PX) {
        wheelLockRef.current = true
        wheelAccRef.current = 0
        goSideRef.current('fund')
      } else if (wheelAccRef.current <= -WHEEL_COMMIT_PX) {
        wheelLockRef.current = true
        wheelAccRef.current = 0
        goSideRef.current('send')
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      if (wheelIdleTimerRef.current != null) window.clearTimeout(wheelIdleTimerRef.current)
    }
  }, [openShowcaseSignup])

  const shared = {
    onCardClick,
    onCreditSurprise,
    onApyPillClick,
    fxRates,
  }

  const swiping = dragging || settling

  return (
    <div
      className={`home-card-sides-wrap${swiping ? ' is-swiping' : ''}${isWideDesktop ? ' is-wide-desktop' : ''}${reduceMotion ? ' is-reduced-motion' : ''}`}
      data-side={homeSide}
    >
      <div
        ref={viewportRef}
        className="home-card-sides"
        style={viewportH > 0 ? { height: viewportH } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        <div
          className={[
            'home-card-sides-track',
            dragging ? 'is-dragging' : '',
            settling && homeSideMotion === 'fab' ? 'is-settling-fab' : '',
            settling && homeSideMotion !== 'fab' ? 'is-settling' : '',
            ySettling ? 'is-y-settling' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          style={{
            transform: isWideDesktop ? undefined : `translate3d(${tx}px, ${dragY}px, 0)`,
            width: isWideDesktop ? undefined : paneW > 0 ? paneW * 2 : '200%',
          }}
        >
          <div
            className="home-card-sides-pane"
            aria-hidden={!isWideDesktop && homeSide !== 'send'}
            role={isWideDesktop && homeSide !== 'send' ? 'button' : undefined}
            tabIndex={isWideDesktop && homeSide !== 'send' ? 0 : undefined}
            aria-label={isWideDesktop && homeSide !== 'send' ? 'Show send cards' : undefined}
            style={!isWideDesktop && paneW > 0 ? { flexBasis: paneW, width: paneW, maxWidth: paneW } : undefined}
            onClick={(event) => {
              if (!isWideDesktop || homeSide === 'send') return
              event.stopPropagation()
              goSide('send')
            }}
            onKeyDown={(event) => {
              if (!isWideDesktop || homeSide === 'send') return
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              goSide('send')
            }}
          >
            <CardStack
              ref={ref}
              modeOverride="desk"
              interactive={!showcase && homeSide === 'send' && !dragging}
              onTopCardChange={(cardType) => {
                sendTopRef.current = cardType
                if (homeSideRef.current === 'send') onTopCardChangeRef.current?.(cardType)
              }}
              flipControllerRef={flipControllerRef}
              aiCycleControllerRef={aiCycleControllerRef}
              {...shared}
            />
          </div>
          <div
            className="home-card-sides-pane"
            aria-hidden={!isWideDesktop && homeSide !== 'fund'}
            role={isWideDesktop && homeSide !== 'fund' ? 'button' : undefined}
            tabIndex={isWideDesktop && homeSide !== 'fund' ? 0 : undefined}
            aria-label={isWideDesktop && homeSide !== 'fund' ? 'Show vault cards' : undefined}
            style={!isWideDesktop && paneW > 0 ? { flexBasis: paneW, width: paneW, maxWidth: paneW } : undefined}
            onClick={(event) => {
              if (!isWideDesktop || homeSide === 'fund') return
              event.stopPropagation()
              goSide('fund')
            }}
            onKeyDown={(event) => {
              if (!isWideDesktop || homeSide === 'fund') return
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              goSide('fund')
            }}
          >
            <CardStack
              modeOverride="earn"
              interactive={!showcase && homeSide === 'fund' && !dragging}
              onTopCardChange={(cardType) => {
                fundTopRef.current = cardType
                if (homeSideRef.current === 'fund') onTopCardChangeRef.current?.(cardType)
              }}
              {...shared}
            />
          </div>
        </div>
      </div>

      <div
        className="home-card-sides-markers"
        role="tablist"
        aria-label="Home card side"
        hidden={isWideDesktop}
      >
        <button
          type="button"
          role="tab"
          className={`home-card-sides-dot${homeSide === 'send' ? ' is-active' : ''}`}
          aria-selected={homeSide === 'send'}
          aria-label="Send cards"
          onClick={() => goSide('send')}
        />
        <button
          type="button"
          role="tab"
          className={`home-card-sides-dot${homeSide === 'fund' ? ' is-active' : ''}`}
          aria-selected={homeSide === 'fund'}
          aria-label="Fund cards"
          onClick={() => goSide('fund')}
        />
      </div>
    </div>
  )
})

export default HomeCardSides
