'use client'

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { TSDECK_SLIDES, TSDECK_SLIDE_CSS, type TsDeckCounter } from './slidesData'

const SLIDE_W = 1280
const SLIDE_H = 720
const TOTAL = TSDECK_SLIDES.length

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function parseHash(): number {
  if (typeof window === 'undefined') return 1
  const raw = window.location.hash.replace(/^#/, '')
  const n = parseInt(raw, 10)
  if (!Number.isFinite(n) || n < 1 || n > TOTAL) return 1
  return n
}

function formatCount(c: TsDeckCounter, p: number): string {
  const e = 1 - Math.pow(1 - p, 3)
  const n = p >= 1 ? c.v : c.v * e
  return `${c.pre}${n.toFixed(c.d)}${c.suf}`
}

function htmlWithFinalCounts(html: string, counters: TsDeckCounter[]): string {
  return html.replace(
    /<span data-tsdeck-count="(\d+)"><\/span>/g,
    (_m, i: string) => {
      const c = counters[Number(i)]
      return `<span data-tsdeck-count="${i}">${c ? formatCount(c, 1) : ''}</span>`
    },
  )
}

function runCounters(
  root: HTMLElement,
  counters: TsDeckCounter[],
  reduced: boolean,
): () => void {
  const nodes = Array.from(
    root.querySelectorAll<HTMLElement>('[data-tsdeck-count]'),
  )
  if (!counters.length || !nodes.length) return () => {}

  const paint = (p: number) => {
    for (const el of nodes) {
      const i = Number(el.dataset.tsdeckCount)
      const c = counters[i]
      if (!c) continue
      el.textContent = formatCount(c, p)
    }
  }

  if (reduced) {
    paint(1)
    return () => {}
  }

  let raf = 0
  let to = 0
  paint(0)
  to = window.setTimeout(() => {
    const t0 = performance.now()
    const dur = 1600
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur)
      paint(p)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
  }, 350)

  return () => {
    cancelAnimationFrame(raf)
    clearTimeout(to)
  }
}

function syncVideos(root: HTMLElement, active: boolean) {
  const videos = root.querySelectorAll('video')
  videos.forEach((v) => {
    v.muted = true
    v.loop = true
    v.playsInline = true
    v.setAttribute('playsinline', '')
    v.setAttribute('muted', '')
    if (active) {
      const play = v.play()
      if (play && typeof play.catch === 'function') play.catch(() => {})
    } else {
      v.pause()
      try {
        v.currentTime = 0
      } catch {
        /* ignore */
      }
    }
  })
}

export function TsDeckClient() {
  const [index, setIndex] = useState(1)
  const [scale, setScale] = useState(1)
  const [mountKey, setMountKey] = useState(0)
  const stageRef = useRef<HTMLDivElement>(null)
  const touchRef = useRef<{ x: number; y: number } | null>(null)
  const swipedRef = useRef(false)

  const slide = useMemo(
    () => TSDECK_SLIDES.find((s) => s.id === index) ?? TSDECK_SLIDES[0],
    [index],
  )

  const go = useCallback((next: number) => {
    const clamped = Math.min(TOTAL, Math.max(1, next))
    setIndex(clamped)
    setMountKey((k) => k + 1)
    if (typeof window !== 'undefined') {
      const hash = `#${clamped}`
      if (window.location.hash !== hash) {
        window.history.replaceState(null, '', hash)
      }
    }
  }, [])

  useEffect(() => {
    go(parseHash())
    const onHash = () => {
      const n = parseHash()
      setIndex(n)
      setMountKey((k) => k + 1)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount once for hash boot
  }, [])

  useLayoutEffect(() => {
    const fit = () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      setScale(Math.min(vw / SLIDE_W, vh / SLIDE_H))
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  useEffect(() => {
    const root = stageRef.current
    if (!root) return
    const stopCounters = runCounters(
      root,
      slide.counters,
      prefersReducedMotion(),
    )
    syncVideos(root, true)
    return () => {
      stopCounters()
      syncVideos(root, false)
    }
  }, [slide, mountKey])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault()
        go(index + 1)
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        go(index - 1)
      } else if (e.key === 'Home') {
        e.preventDefault()
        go(1)
      } else if (e.key === 'End') {
        e.preventDefault()
        go(TOTAL)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, index])

  const onClick = (e: React.MouseEvent) => {
    if (swipedRef.current) {
      swipedRef.current = false
      return
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const x = e.clientX - rect.left
    if (x < rect.width * 0.35) go(index - 1)
    else go(index + 1)
  }

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.changedTouches[0]
    if (!t) return
    touchRef.current = { x: t.clientX, y: t.clientY }
    swipedRef.current = false
  }

  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchRef.current
    touchRef.current = null
    if (!start) return
    const t = e.changedTouches[0]
    if (!t) return
    const dx = t.clientX - start.x
    const dy = t.clientY - start.y
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy)) return
    swipedRef.current = true
    if (dx < 0) go(index + 1)
    else go(index - 1)
  }

  const shellCss = `
${TSDECK_SLIDE_CSS}

.tsdeck-root {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: #0a0a0a;
  overflow: hidden;
  user-select: none;
  -webkit-user-select: none;
  touch-action: pan-y;
  font-family: 'DM Sans', system-ui, sans-serif;
}

.tsdeck-letterbox {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tsdeck-stage {
  width: ${SLIDE_W}px;
  height: ${SLIDE_H}px;
  transform-origin: center center;
  flex: none;
  position: relative;
}

.tsdeck-stage video {
  pointer-events: none;
}

.tsdeck-chrome {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 18px;
  display: flex;
  justify-content: center;
  pointer-events: none;
  z-index: 2;
}

.tsdeck-counter {
  font-family: 'DM Sans', system-ui, sans-serif;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.4px;
  color: rgba(255, 255, 255, 0.55);
  background: rgba(0, 0, 0, 0.35);
  padding: 6px 12px;
  border-radius: 999px;
}

@media print {
  @page {
    size: 1280px 720px;
    margin: 0;
  }

  html,
  body {
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .tsdeck-root {
    position: static !important;
    background: #fff !important;
    overflow: visible !important;
    height: auto !important;
  }

  .tsdeck-letterbox {
    display: block !important;
    position: static !important;
  }

  .tsdeck-chrome {
    display: none !important;
  }

  .tsdeck-stage {
    transform: none !important;
    page-break-after: always;
    break-after: page;
    box-shadow: none !important;
    overflow: hidden !important;
  }

  .tsdeck-stage * {
    box-shadow: none !important;
    animation: none !important;
    transition: none !important;
  }

  .tsdeck-print-only {
    display: block !important;
  }

  .tsdeck-screen-only {
    display: none !important;
  }
}

@media screen {
  .tsdeck-print-only {
    display: none !important;
  }
}
`

  return (
    <div className="tsdeck-root">
      <style dangerouslySetInnerHTML={{ __html: shellCss }} />

      <div
        className="tsdeck-letterbox tsdeck-screen-only"
        onClick={onClick}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        role="presentation"
      >
        <div
          className="tsdeck-stage"
          style={{ transform: `scale(${scale})` }}
          ref={stageRef}
          key={`${index}-${mountKey}`}
          dangerouslySetInnerHTML={{ __html: slide.html }}
        />
      </div>

      <div className="tsdeck-chrome tsdeck-screen-only" aria-hidden>
        <span className="tsdeck-counter">
          {String(index).padStart(2, '0')} / {String(TOTAL).padStart(2, '0')}
        </span>
      </div>

      <div className="tsdeck-print-only" aria-hidden>
        {TSDECK_SLIDES.map((s) => (
          <div
            key={s.id}
            className="tsdeck-stage"
            dangerouslySetInnerHTML={{
              __html: htmlWithFinalCounts(s.html, s.counters),
            }}
          />
        ))}
      </div>
    </div>
  )
}
