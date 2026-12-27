import { prefersReducedMotion } from '@/lib/deskSnap'
import type { HomeSide } from '@/store/deskChrome'

export type DeskCardOrigin = {
  left: number
  top: number
  width: number
  height: number
  imageSrc: string
  radius: number
  side: HomeSide
}

const GROW_MS = 420
const PICTURE_MS = 280

let origin: DeskCardOrigin | null = null
let cloneEl: HTMLDivElement | null = null
let openTimer = 0
let closeTimer = 0

function readRadius(el: Element): number {
  const raw = getComputedStyle(el).borderRadius
  const n = parseFloat(raw)
  return Number.isFinite(n) ? n : 22
}

export function captureDeskCardOrigin(side: HomeSide): DeskCardOrigin | null {
  if (typeof document === 'undefined') return null
  const stack = document.querySelector<HTMLElement>(`[data-home-stack="${side}"]`)
  const canvas =
    stack?.querySelector<HTMLElement>('[data-home-top-card] .card-canvas') ??
    stack?.querySelector<HTMLElement>('.card-canvas')
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (rect.width < 8 || rect.height < 8) return null
  const img = canvas.querySelector('img')
  const imageSrc = img?.currentSrc || img?.src || ''
  if (!imageSrc) return null
  origin = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    imageSrc,
    radius: readRadius(canvas),
    side,
  }
  return origin
}

export function getDeskCardOrigin(): DeskCardOrigin | null {
  return origin
}

export function clearDeskCardOrigin() {
  origin = null
}

function heroEl(): HTMLElement | null {
  const marked = document.querySelector<HTMLElement>('[data-desk-hero]')
  if (marked) return marked
  const feed = document.querySelector<HTMLElement>('[data-desk-feed]')
  if (!feed) return null
  const tiles = Array.from(feed.querySelectorAll<HTMLElement>('[class*="tile"]'))
  return (
    tiles.find((el) => {
      const rect = el.getBoundingClientRect()
      return rect.height >= 120 && rect.width >= 120
    }) ?? null
  )
}

function heroPictureSrc(hero: HTMLElement): string {
  const img = hero.querySelector('img')
  if (img?.currentSrc || img?.src) return img.currentSrc || img.src
  const video = hero.querySelector('video')
  if (video?.poster) return video.poster
  return ''
}

function setBox(el: HTMLElement, box: { left: number; top: number; width: number; height: number; radius: number }) {
  el.style.left = `${box.left}px`
  el.style.top = `${box.top}px`
  el.style.width = `${box.width}px`
  el.style.height = `${box.height}px`
  el.style.borderRadius = `${box.radius}px`
}

function makeClone(fromSrc: string, toSrc: string): HTMLDivElement {
  const el = document.createElement('div')
  el.className = 'desk-card-grow'
  el.setAttribute('aria-hidden', 'true')
  const from = document.createElement('img')
  from.className = 'desk-card-grow-from'
  from.alt = ''
  from.src = fromSrc
  const to = document.createElement('img')
  to.className = 'desk-card-grow-to'
  to.alt = ''
  to.src = toSrc || fromSrc
  el.append(from, to)
  document.body.appendChild(el)
  return el
}

function removeClone() {
  cloneEl?.remove()
  cloneEl = null
}

function clearGrowChrome() {
  document.body.classList.remove('desk-card-growing', 'desk-card-shrinking')
  document.querySelector('.as-sheet.deskSheet')?.classList.remove('is-card-growing', 'is-card-grown')
}

function feedAtTop(): boolean {
  const feed = document.querySelector<HTMLElement>('[data-desk-feed]')
  return !feed || feed.scrollTop <= 1
}

export function canReverseDeskCardGrow(): boolean {
  if (!origin) return false
  if (prefersReducedMotion()) return false
  if (!feedAtTop()) return false
  return Boolean(heroEl())
}

export function startDeskCardOpen() {
  window.clearTimeout(openTimer)
  if (!origin || prefersReducedMotion()) {
    clearGrowChrome()
    return
  }
  document.body.classList.add('desk-card-growing')
  const started = performance.now()

  const tick = () => {
    const sheet = document.querySelector<HTMLElement>('.as-sheet.deskSheet')
    const hero = heroEl()
    const heroRect = hero?.getBoundingClientRect()
    if (!sheet || !hero || !heroRect || heroRect.height < 40) {
      if (performance.now() - started > 480) {
        clearGrowChrome()
        removeClone()
        return
      }
      openTimer = window.requestAnimationFrame(tick)
      return
    }
    if (!feedAtTop()) {
      clearGrowChrome()
      removeClone()
      return
    }

    sheet.classList.add('is-card-growing')
    const toSrc = heroPictureSrc(hero) || origin!.imageSrc
    removeClone()
    cloneEl = makeClone(origin!.imageSrc, toSrc)
    setBox(cloneEl, origin!)
    cloneEl.getBoundingClientRect()
    cloneEl.classList.add('is-flying')
    setBox(cloneEl, {
      left: heroRect.left,
      top: heroRect.top,
      width: heroRect.width,
      height: heroRect.height,
      radius: readRadius(hero),
    })
    window.setTimeout(() => {
      cloneEl?.classList.add('is-picture-swapped')
    }, PICTURE_MS * 0.45)
    window.setTimeout(() => {
      sheet.classList.add('is-card-grown')
      sheet.classList.remove('is-card-growing')
      document.body.classList.remove('desk-card-growing')
      removeClone()
    }, GROW_MS)
  }

  openTimer = window.requestAnimationFrame(tick)
}

export function startDeskCardClose(): boolean {
  window.clearTimeout(closeTimer)
  if (!canReverseDeskCardGrow() || !origin) return false
  const hero = heroEl()
  const stack = document.querySelector<HTMLElement>(`[data-home-stack="${origin.side}"]`)
  const canvas =
    stack?.querySelector<HTMLElement>('[data-home-top-card] .card-canvas') ??
    stack?.querySelector<HTMLElement>('.card-canvas')
  if (!hero || !canvas) return false

  const heroRect = hero.getBoundingClientRect()
  const cardRect = canvas.getBoundingClientRect()
  if (heroRect.height < 40 || cardRect.height < 8) return false

  const sheet = document.querySelector<HTMLElement>('.as-sheet.deskSheet')
  sheet?.classList.add('is-card-growing')
  sheet?.classList.remove('is-card-grown')
  document.body.classList.add('desk-card-shrinking')

  const toSrc = heroPictureSrc(hero) || origin.imageSrc
  removeClone()
  cloneEl = makeClone(origin.imageSrc, toSrc)
  cloneEl.classList.add('is-picture-swapped')
  setBox(cloneEl, {
    left: heroRect.left,
    top: heroRect.top,
    width: heroRect.width,
    height: heroRect.height,
    radius: readRadius(hero),
  })
  cloneEl.getBoundingClientRect()
  cloneEl.classList.add('is-flying', 'is-reversing')
  cloneEl.classList.remove('is-picture-swapped')
  setBox(cloneEl, {
    left: cardRect.left,
    top: cardRect.top,
    width: cardRect.width,
    height: cardRect.height,
    radius: readRadius(canvas),
  })

  closeTimer = window.setTimeout(() => {
    document.body.classList.remove('desk-card-shrinking')
    removeClone()
    clearGrowChrome()
  }, GROW_MS)
  return true
}

export function abortDeskCardGrow() {
  window.clearTimeout(openTimer)
  window.clearTimeout(closeTimer)
  removeClone()
  clearGrowChrome()
}
