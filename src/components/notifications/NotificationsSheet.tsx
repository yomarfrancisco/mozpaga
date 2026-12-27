'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import ActionSheet from '../ActionSheet'
import { useNotificationsStore } from '@/state/notifications'
import { useActivityUnreadStore } from '@/store/activityUnread'
import { NotificationsList } from './NotificationsList'
import { PayoutCelebrationLayer } from './PayoutCelebrationLayer'
import { PayoutProofHost } from './PayoutProofHost'
import { subscribeToActivityEvents } from '@/lib/activity/activityEvents'
import type { ActivityItem } from '@/store/activity'
import {
  admin_exitDeskPlan,
  admin_getConversionRoutingStatus,
  type ConversionRoutingSummary,
} from '@/lib/transactions/clientFunctions'
import { useDeskPlanStore } from '@/store/deskPlan'
import { resetDeskRevealForLiveRestore } from '@/lib/desk/useProgressiveReveal'
import { isDeskRevealHeld } from '@/lib/desk/deskRevealGate'
import { useAuthStore } from '@/store/auth'
import { useDeskChromeStore } from '@/store/deskChrome'
import {
  abortDeskCardGrow,
  clearDeskCardOrigin,
  startDeskCardClose,
  startDeskCardOpen,
} from '@/lib/desk/deskCardGrow'
import listStyles from '../Inbox/FinancialInboxListSheet.module.css'
import '@/styles/desk-card-grow.css'

/** One Planned→live restore per page load; mid-session Next 24h must survive desk close/open. */
let plannedExitOnPageLoadDone = false

export default function NotificationsSheet() {
  const { isNotificationsOpen, closeNotifications, openedFromCard } = useNotificationsStore()
  const requestClose = useCallback(() => {
    if (useNotificationsStore.getState().openedFromCard) {
      startDeskCardClose()
    } else {
      abortDeskCardGrow()
      clearDeskCardOrigin()
    }
    closeNotifications()
  }, [closeNotifications])
  const isAuthed = useAuthStore((s) => s.isAuthed)
  const applyPlanSummary = useDeskPlanStore((s) => s.applySummary)
  const setLive = useDeskPlanStore((s) => s.setLive)
  const [remoteItems, setRemoteItems] = useState<ActivityItem[]>([])
  const [, setSummary] = useState<ConversionRoutingSummary | null>(null)
  const [deskSessionKey, setDeskSessionKey] = useState(0)
  const wasOpenRef = useRef(false)
  const deskResizeRef = useRef<ResizeObserver | null>(null)
  const deskChromeMode = useDeskChromeStore((s) => s.mode)

  // ActionSheet mounts its portal one layout pass after open, so a ref callback
  // is what actually sees the sheet body. Height drives the one-screen video tile.
  const setDeskBody = useCallback((el: HTMLDivElement | null) => {
    deskResizeRef.current?.disconnect()
    deskResizeRef.current = null
    if (!el) return
    const apply = () => {
      const h = el.clientHeight
      if (h > 0) el.style.setProperty('--desk-video-visible-h', `${h}px`)
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(el)
    deskResizeRef.current = ro
  }, [])

  // A normal desk open must seed history as already settled. Do not remount
  // the list here — on iPhone, remounting the full feed on every reopen OOMs.
  // Preserve the reveal queue only when the desk was temporarily closed by
  // its own keypad during an active live/planned sequence.
  useLayoutEffect(() => {
    const opening = isNotificationsOpen && !wasOpenRef.current
    if (opening && !isDeskRevealHeld()) {
      resetDeskRevealForLiveRestore()
    }
    if (opening && openedFromCard) startDeskCardOpen()
    if (!isNotificationsOpen && wasOpenRef.current) {
      window.setTimeout(() => {
        abortDeskCardGrow()
        clearDeskCardOrigin()
      }, 440)
    }
    wasOpenRef.current = isNotificationsOpen
  }, [isNotificationsOpen, openedFromCard])

  // Keep the feed warm while the sheet is closed, so opening the desk is immediate.
  useEffect(() => {
    if (!isAuthed) {
      setRemoteItems([])
      return
    }
    return subscribeToActivityEvents(setRemoteItems)
  }, [isAuthed])

  useEffect(() => {
    if (!isNotificationsOpen) return
    useActivityUnreadStore.getState().markSeen()
    window.scrollTo(0, 0)
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [isNotificationsOpen])

  // Phone: swipe down from the top of the feed, and the back gesture, return home.
  useEffect(() => {
    if (!isNotificationsOpen) return
    if (window.matchMedia('(min-width: 1200px)').matches) return

    window.history.pushState({ pagaDesk: true }, '')
    const onPop = () => {
      requestClose()
    }
    window.addEventListener('popstate', onPop)

    let startY: number | null = null
    let sheet: HTMLElement | null = null
    const feedEl = () => document.querySelector<HTMLElement>('[data-desk-feed]')
    const onStart = (event: TouchEvent) => {
      const feed = feedEl()
      if (!feed || feed.scrollTop > 0) {
        startY = null
        return
      }
      startY = event.touches[0]?.clientY ?? null
    }
    const onEnd = (event: TouchEvent) => {
      if (startY == null) return
      const y = event.changedTouches[0]?.clientY ?? startY
      const feed = feedEl()
      if (y - startY > 96 && (!feed || feed.scrollTop <= 0)) {
        requestClose()
      }
      startY = null
    }
    let tries = 0
    let frame = 0
    const bind = () => {
      sheet = document.querySelector<HTMLElement>('.as-sheet.deskSheet')
      if (!sheet) {
        if (tries > 8) return
        tries += 1
        frame = window.requestAnimationFrame(bind)
        return
      }
      sheet.addEventListener('touchstart', onStart, { passive: true })
      sheet.addEventListener('touchend', onEnd, { passive: true })
      sheet.addEventListener('touchcancel', onEnd, { passive: true })
    }
    frame = window.requestAnimationFrame(bind)

    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('popstate', onPop)
      sheet?.removeEventListener('touchstart', onStart)
      sheet?.removeEventListener('touchend', onEnd)
      sheet?.removeEventListener('touchcancel', onEnd)
      if (window.history.state?.pagaDesk) window.history.back()
    }
  }, [isNotificationsOpen, requestClose])

  // Phone pop-up: focus the sheet on open, then return it to the icon that opened it.
  useEffect(() => {
    if (!isNotificationsOpen) return
    if (window.matchMedia('(min-width: 1200px)').matches) return

    const pinVaultTop = () => {
      const feed = document.querySelector<HTMLElement>('[data-desk-feed]')
      if (feed?.getAttribute('data-earn-panel') === 'true') feed.scrollTop = 0
    }
    const focusSheet = () => {
      const sheet = document.querySelector<HTMLElement>('.as-sheet.deskSheet')
      if (!sheet) return false
      sheet.setAttribute('tabindex', '-1')
      // Safari scrolls the vault feed when the sheet takes focus unless this is suppressed.
      sheet.focus({ preventScroll: true })
      pinVaultTop()
      return document.activeElement === sheet
    }
    let tries = 0
    let frame = 0
    const tick = () => {
      if (focusSheet() || tries > 8) return
      tries += 1
      frame = window.requestAnimationFrame(tick)
    }
    frame = window.requestAnimationFrame(tick)
    // Safari can still nudge the feed after focus; keep the vault on its first message.
    let pinLeft = 12
    let pinFrame = 0
    const pinTick = () => {
      pinVaultTop()
      pinLeft -= 1
      if (pinLeft > 0) pinFrame = window.requestAnimationFrame(pinTick)
    }
    pinFrame = window.requestAnimationFrame(pinTick)

    return () => {
      window.cancelAnimationFrame(frame)
      window.cancelAnimationFrame(pinFrame)
      let backTries = 0
      const restore = () => {
        const side = useDeskChromeStore.getState().homeSide
        const fromCard = useNotificationsStore.getState().openedFromCard
        const target = fromCard
          ? document.querySelector<HTMLElement>(`[data-home-stack="${side}"]`)
          : document.querySelector<HTMLElement>(
              side === 'fund' ? '.home-side-switch-btn--fund' : '.home-side-switch-btn--send'
            )
        if (target) {
          target.focus({ preventScroll: true })
          return
        }
        if (backTries > 8) return
        backTries += 1
        window.requestAnimationFrame(restore)
      }
      window.requestAnimationFrame(restore)
    }
  }, [isNotificationsOpen])

  // Desktop pop-up: keep keyboard focus inside, then return it to the icon that opened it.
  useEffect(() => {
    if (!isNotificationsOpen) return
    if (!window.matchMedia('(min-width: 1200px)').matches) return

    const home = document.querySelector('.overlay-glass--home')
    const bar = document.querySelector('.bottom-menu')
    home?.setAttribute('inert', '')
    bar?.setAttribute('inert', '')

    const sheet = () => document.querySelector<HTMLElement>('.as-sheet.deskSheet')
    const focusables = () => {
      const root = sheet()
      if (!root) return []
      return Array.from(root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )).filter((el) => el.offsetParent !== null || el === document.activeElement)
    }

    const focusClose = () => {
      const close = sheet()?.querySelector<HTMLElement>('[aria-label="Close"]')
      close?.focus()
    }
    const frame = window.requestAnimationFrame(focusClose)

    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      if (document.querySelector('[aria-label="Proof of payment"]')) return
      const items = focusables()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (event.shiftKey && (active === first || !sheet()?.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !sheet()?.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)

    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('keydown', onKey)
      home?.removeAttribute('inert')
      bar?.removeAttribute('inert')
      const side = useDeskChromeStore.getState().homeSide
      const fromCard = useNotificationsStore.getState().openedFromCard
      const target = fromCard
        ? document.querySelector<HTMLElement>(`[data-home-stack="${side}"]`)
        : document.querySelector<HTMLElement>(
            side === 'fund' ? '.home-side-switch-btn--fund' : '.home-side-switch-btn--send'
          )
      target?.focus()
    }
  }, [isNotificationsOpen])

  // On first desk open after a hard refresh, drop last session's Planned sim.
  // This runs behind the already-visible feed; it must never gate desk content.
  useEffect(() => {
    if (!isNotificationsOpen || !isAuthed) return
    let cancelled = false
    void (async () => {
      try {
        const row = await admin_getConversionRoutingStatus()
        if (cancelled) return
        const exitStalePlanned = row?.deskMode === 'planned' && !plannedExitOnPageLoadDone
        plannedExitOnPageLoadDone = true
        if (exitStalePlanned) {
          const live = await admin_exitDeskPlan()
          if (cancelled) return
          resetDeskRevealForLiveRestore()
          setDeskSessionKey((key) => key + 1)
          setSummary(live)
          applyPlanSummary(live)
          setLive()
        } else {
          setSummary(row)
          applyPlanSummary(row)
        }
      } catch {
        if (!cancelled) {
          plannedExitOnPageLoadDone = true
          setSummary(null)
          setLive()
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [isNotificationsOpen, isAuthed, applyPlanSummary, setLive])

  useEffect(() => {
    if (!isNotificationsOpen || !isAuthed) return
    let cancelled = false
    const load = () => {
      void admin_getConversionRoutingStatus()
        .then((row) => {
          if (cancelled) return
          setSummary(row)
          applyPlanSummary(row)
        })
        .catch(() => {
          if (!cancelled) setSummary(null)
        })
    }
    const timer = window.setInterval(load, 20_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [isNotificationsOpen, isAuthed, applyPlanSummary])

  return (
    <ActionSheet
      open={isNotificationsOpen}
      onClose={requestClose}
      title=""
      size="tall"
      ariaLabelledBy="desk-sheet-title"
      className={`${listStyles.financialInboxSheet} financialInboxSheet ${listStyles.deskSheet} deskSheet inboxTallSheet`}
    >
      <div
        ref={setDeskBody}
        className={`${listStyles.content} ${listStyles.activityContent} ${listStyles.deskContent}`}
      >
        <h2 id="desk-sheet-title" className={listStyles.deskSheetTitle}>
          {deskChromeMode === 'earn' ? 'Vault' : 'Routing desk'}
        </h2>
        {isAuthed ? (
          <NotificationsList key={deskSessionKey} prefetchedItems={remoteItems} />
        ) : null}
        <PayoutCelebrationLayer />
        <PayoutProofHost />
      </div>
    </ActionSheet>
  )
}
