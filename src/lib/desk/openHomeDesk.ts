import { captureDeskCardOrigin } from '@/lib/desk/deskCardGrow'
import { useNotificationsStore } from '@/state/notifications'
import { useDeskChromeStore, type HomeSide } from '@/store/deskChrome'

/** Swallow the leftover tap of a double-tap so it cannot close the desk or press inside it. */
const DESK_OPEN_GUARD_MS = 480

let guardUntil = 0
let guardListening = false

function disarmDeskOpenClickGuard() {
  if (!guardListening || typeof window === 'undefined') return
  guardListening = false
  window.removeEventListener('click', swallowDeskOpenClick, true)
  window.removeEventListener('pointerdown', swallowDeskOpenClick, true)
  window.removeEventListener('pointerup', swallowDeskOpenClick, true)
  window.removeEventListener('touchend', swallowDeskOpenClick, true)
}

function swallowDeskOpenClick(event: Event) {
  if (performance.now() > guardUntil) {
    disarmDeskOpenClickGuard()
    return
  }
  event.preventDefault()
  event.stopPropagation()
  event.stopImmediatePropagation()
}

export function armDeskOpenClickGuard(ms = DESK_OPEN_GUARD_MS) {
  if (typeof window === 'undefined') return
  guardUntil = performance.now() + ms
  if (guardListening) return
  guardListening = true
  window.addEventListener('click', swallowDeskOpenClick, true)
  window.addEventListener('pointerdown', swallowDeskOpenClick, true)
  window.addEventListener('pointerup', swallowDeskOpenClick, true)
  window.addEventListener('touchend', swallowDeskOpenClick, true)
  window.setTimeout(disarmDeskOpenClickGuard, ms + 20)
}

/** Open the desk for this home side the same way a card tap does. */
export function openHomeDesk(side: HomeSide) {
  if (useNotificationsStore.getState().isNotificationsOpen) return
  if (useDeskChromeStore.getState().homeSide !== side) {
    useDeskChromeStore.getState().setHomeSide(side)
  }
  captureDeskCardOrigin(side)
  useNotificationsStore.getState().openNotifications({ fromCard: true })
  armDeskOpenClickGuard()
}
