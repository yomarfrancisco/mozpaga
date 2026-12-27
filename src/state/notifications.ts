import { create } from 'zustand'

type OpenNotificationsOpts = {
  fromCard?: boolean
}

type NotificationsState = {
  isNotificationsOpen: boolean
  openedFromCard: boolean
  openNotifications: (opts?: OpenNotificationsOpts) => void
  closeNotifications: () => void
}

export const useNotificationsStore = create<NotificationsState>((set) => ({
  isNotificationsOpen: false,
  openedFromCard: false,
  openNotifications: (opts) =>
    set({ isNotificationsOpen: true, openedFromCard: Boolean(opts?.fromCard) }),
  closeNotifications: () => set({ isNotificationsOpen: false }),
}))
