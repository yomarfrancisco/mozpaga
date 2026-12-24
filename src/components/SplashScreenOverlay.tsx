'use client'

import { useLayoutEffect, useRef } from 'react'
import Image from 'next/image'
import clsx from 'clsx'
import { useHomeArrivalStore } from '@/store/homeArrival'
import { DESK_SNAP_EASE, HOME_ARRIVE_MS, prefersReducedMotion } from '@/lib/deskSnap'
import styles from './SplashScreenOverlay.module.css'

const G_SRC = '/assets/core/Distressed_Charcoal_G_Logo.png'

export default function SplashScreenOverlay() {
  const phase = useHomeArrivalStore((s) => s.phase)
  const source = useHomeArrivalStore((s) => s.source)
  const bootHint = useHomeArrivalStore((s) => s.bootHint)
  const wrapRef = useRef<HTMLDivElement>(null)
  const logoRef = useRef<HTMLDivElement>(null)
  const offline = bootHint === 'offline'
  const still = bootHint === 'still'
  const desktopSignupArrive =
    source === 'signup' &&
    phase === 'arrive' &&
    typeof window !== 'undefined' &&
    window.matchMedia('(min-width: 1200px)').matches

  useLayoutEffect(() => {
    if (phase === 'idle' || phase === 'done') {
      delete document.documentElement.dataset.homeArrival
      delete document.documentElement.dataset.homeArrivalSource
      return
    }
    document.documentElement.dataset.homeArrival = phase
    if (source) document.documentElement.dataset.homeArrivalSource = source
    else delete document.documentElement.dataset.homeArrivalSource
  }, [phase, source])

  useLayoutEffect(() => {
    return () => {
      delete document.documentElement.dataset.homeArrival
      delete document.documentElement.dataset.homeArrivalSource
    }
  }, [])

  useLayoutEffect(() => {
    if (phase !== 'arrive') return
    const wrap = wrapRef.current
    const logo = logoRef.current
    if (!wrap || !logo) return
    if (
      source === 'signup' &&
      window.matchMedia('(min-width: 1200px)').matches
    ) {
      wrap.style.backgroundColor = 'transparent'
      wrap.style.opacity = '0'
      return
    }

    logo.style.animation = 'none'
    logo.style.transform = 'none'

    if (prefersReducedMotion()) {
      wrap.style.transition = `opacity 220ms ease`
      wrap.style.opacity = '0'
      return
    }

    const home = document.querySelector(
      '#home-g-logo, .overlay-glass--home .gobankless-logo, .gobankless-logo'
    ) as HTMLElement | null
    const desktopHome = window.matchMedia('(min-width: 1200px)').matches
    const signedOutHome = document.documentElement.dataset.homeAuth === 'out'
    const homeHidden =
      !!home &&
      (getComputedStyle(home).visibility === 'hidden' ||
        getComputedStyle(home).display === 'none')
    const homeParked = !!home && !homeHidden && (!desktopHome || signedOutHome)
    if (!homeParked) {
      wrap.style.transition = `opacity ${HOME_ARRIVE_MS}ms ${DESK_SNAP_EASE}, background-color ${HOME_ARRIVE_MS}ms ${DESK_SNAP_EASE}`
      wrap.style.backgroundColor = 'transparent'
      wrap.style.opacity = '0'
      logo.style.transition = `opacity ${HOME_ARRIVE_MS}ms ${DESK_SNAP_EASE}`
      logo.style.opacity = '0'
      return
    }

    const from = logo.getBoundingClientRect()
    const to = home.getBoundingClientRect()
    const dx = to.left + to.width / 2 - (from.left + from.width / 2)
    const dy = to.top + to.height / 2 - (from.top + from.height / 2)
    const scale = from.width > 0 ? to.width / from.width : 1

    wrap.style.transition = `background-color ${HOME_ARRIVE_MS}ms ${DESK_SNAP_EASE}`
    wrap.style.backgroundColor = 'transparent'
    logo.style.transition = `transform ${HOME_ARRIVE_MS}ms ${DESK_SNAP_EASE}`
    logo.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`
  }, [phase])

  if (phase === 'idle' || phase === 'done') return null

  return (
    <div
      ref={wrapRef}
      className={clsx(
        styles.wrap,
        phase === 'cover' && styles.wrapCover,
        offline && styles.wrapInteractive
      )}
      style={
        desktopSignupArrive
          ? { background: 'transparent', opacity: 0 }
          : undefined
      }
      aria-hidden={!offline}
    >
      <div
        ref={logoRef}
        className={clsx(
          styles.logoWrapper,
          phase === 'pulse' && !offline && styles.logoPulse,
          phase === 'arrive' && styles.logoFly,
          offline && styles.logoDim
        )}
      >
        <Image
          src={G_SRC}
          alt=""
          fill
          style={{ objectFit: 'contain' }}
          priority
          sizes="108px"
        />
      </div>
      {still || offline ? (
        <div className={styles.copyDock}>
          {still ? (
            <p className={styles.stillLine}>Still connecting…</p>
          ) : (
            <>
              <p className={styles.offlineTitle}>No connection.</p>
              <p className={styles.offlineBody}>Check your signal or Wi-Fi.</p>
              <button
                type="button"
                className={styles.tryAgain}
                onClick={() => useHomeArrivalStore.getState().retrySplash()}
              >
                Try again
              </button>
            </>
          )}
        </div>
      ) : null}
    </div>
  )
}
