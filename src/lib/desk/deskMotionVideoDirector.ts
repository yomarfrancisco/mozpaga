'use client'

import {
  bindDeskVideoFlag,
  canPlayDeskMotionVideo,
  deskVideosDisabled,
  subscribeDeskVideoFlag,
} from '@/lib/desk/deskMotionVideo'
import { useConnectivityStore } from '@/store/connectivity'

export type DeskMotionSlot = {
  id: number
  root: HTMLElement
  getVideo: () => HTMLVideoElement | null
  src: string
  enabled: boolean
  ratio: number
  near: boolean
}

const THRESHOLDS = [0, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 1]
/** Play only if this much of the tile is on screen. */
const PLAY_MIN_RATIO = 0.2
let nextId = 1
const slots = new Map<number, DeskMotionSlot>()
let observer: IntersectionObserver | null = null
let bound = false
let unbindFlag: (() => void) | null = null
let unsubFlag: (() => void) | null = null
let raf = 0
let tabHidden = false

function viewportH(): number {
  return typeof window === 'undefined' ? 800 : window.innerHeight || 800
}

function isNear(root: HTMLElement): boolean {
  const rect = root.getBoundingClientRect()
  const vh = viewportH()
  return rect.bottom > -vh && rect.top < vh * 2
}

function intersectionRatioOf(root: HTMLElement): number {
  const r = root.getBoundingClientRect()
  const vh = viewportH()
  const vw = typeof window === 'undefined' ? 0 : window.innerWidth || 0
  const visH = Math.min(r.bottom, vh) - Math.max(r.top, 0)
  const visW = Math.min(r.right, vw) - Math.max(r.left, 0)
  if (visH <= 0 || visW <= 0 || r.width <= 0 || r.height <= 0) return 0
  return Math.min(1, (visH * visW) / (r.width * r.height))
}

function refreshGeometry(slot: DeskMotionSlot): void {
  slot.near = isNear(slot.root)
  slot.ratio = intersectionRatioOf(slot.root)
}

function videoHasSrc(el: HTMLVideoElement, src: string): boolean {
  if (!src) return false
  const attr = el.getAttribute('src') || ''
  if (attr === src) return true
  try {
    return el.currentSrc.endsWith(src) || el.src.endsWith(src)
  } catch {
    return false
  }
}

function unload(el: HTMLVideoElement): void {
  if (!el.getAttribute('src') && !el.currentSrc) {
    if (!el.paused) el.pause()
    return
  }
  el.pause()
  el.removeAttribute('src')
  el.load()
}

function visibleScore(slot: DeskMotionSlot): number {
  const r = slot.root.getBoundingClientRect()
  return slot.ratio * Math.max(0, r.width) * Math.max(0, r.height)
}

function load(el: HTMLVideoElement, src: string): void {
  if (videoHasSrc(el, src)) return
  el.preload = 'metadata'
  el.setAttribute('src', src)
}

function playOnce(el: HTMLVideoElement): void {
  if (!el.getAttribute('src') && !el.currentSrc) return
  if (!el.paused) return
  const p = el.play()
  if (p && typeof p.catch === 'function') p.catch(() => undefined)
}

function pauseEl(el: HTMLVideoElement): void {
  if (!el.paused) el.pause()
}

function ensureObserver(): IntersectionObserver | null {
  if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
    return null
  }
  if (observer) return observer
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const slot = findByRoot(entry.target)
        if (!slot) continue
        slot.ratio = entry.isIntersecting ? entry.intersectionRatio : 0
        slot.near = isNear(slot.root)
      }
      scheduleApply()
    },
    { root: null, threshold: THRESHOLDS, rootMargin: '0px' }
  )
  return observer
}

function findByRoot(node: Element): DeskMotionSlot | null {
  const list = Array.from(slots.values())
  for (let i = 0; i < list.length; i++) {
    if (list[i].root === node) return list[i]
  }
  return null
}

function bindGlobal(): void {
  if (bound || typeof window === 'undefined') return
  bound = true
  tabHidden = document.hidden
  unbindFlag = bindDeskVideoFlag()
  unsubFlag = subscribeDeskVideoFlag(scheduleApply)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', scheduleApply)
  window.addEventListener('offline', scheduleApply)
}

function unbindGlobalIfIdle(): void {
  if (slots.size > 0) return
  if (!bound) return
  bound = false
  document.removeEventListener('visibilitychange', onVisibility)
  window.removeEventListener('online', scheduleApply)
  window.removeEventListener('offline', scheduleApply)
  unbindFlag?.()
  unbindFlag = null
  unsubFlag?.()
  unsubFlag = null
  observer?.disconnect()
  observer = null
}

function onVisibility(): void {
  tabHidden = document.hidden
  apply()
}

function scheduleApply(): void {
  if (raf) return
  raf = window.requestAnimationFrame(() => {
    raf = 0
    apply()
  })
}

function apply(): void {
  const online = useConnectivityStore.getState().online
  const allowMotion = canPlayDeskMotionVideo(online)
  const freeze = tabHidden || deskVideosDisabled() || !allowMotion

  const list = Array.from(slots.values())
  let best: DeskMotionSlot | null = null
  for (let i = 0; i < list.length; i++) {
    const slot = list[i]
    refreshGeometry(slot)
    if (freeze || !slot.enabled) continue
    if (slot.ratio < PLAY_MIN_RATIO) continue
    if (!best || visibleScore(slot) > visibleScore(best)) best = slot
  }

  for (let i = 0; i < list.length; i++) {
    const slot = list[i]
    const el = slot.getVideo()
    if (!el) continue
    const wantNear = slot.enabled && slot.near && !freeze
    if (!wantNear) {
      pauseEl(el)
      unload(el)
      continue
    }
    load(el, slot.src)
    if (best && slot.id === best.id) playOnce(el)
    else pauseEl(el)
  }
}

export function registerDeskMotionVideo(params: {
  root: HTMLElement
  src: string
  enabled: boolean
  getVideo: () => HTMLVideoElement | null
}): () => void {
  bindGlobal()
  const id = nextId++
  const slot: DeskMotionSlot = {
    id,
    root: params.root,
    getVideo: params.getVideo,
    src: params.src,
    enabled: params.enabled,
    ratio: intersectionRatioOf(params.root),
    near: isNear(params.root),
  }
  slots.set(id, slot)
  const obs = ensureObserver()
  obs?.observe(params.root)
  scheduleApply()
  return () => {
    slots.delete(id)
    obs?.unobserve(params.root)
    const el = params.getVideo()
    if (el) {
      pauseEl(el)
      unload(el)
    }
    scheduleApply()
    unbindGlobalIfIdle()
  }
}

export function updateDeskMotionVideo(
  root: HTMLElement,
  patch: { src?: string; enabled?: boolean }
): void {
  const slot = findByRoot(root)
  if (!slot) return
  if (patch.src != null) slot.src = patch.src
  if (patch.enabled != null) slot.enabled = patch.enabled
  slot.near = isNear(slot.root)
  scheduleApply()
}
