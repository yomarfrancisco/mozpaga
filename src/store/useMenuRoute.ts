import { create } from 'zustand'
import { DEFAULT_FROM, DEFAULT_TO } from '@/lib/menu/currentRoute'

type MenuRouteState = {
  from: string
  to: string
  setFrom: (code: string) => void
  setTo: (code: string) => void
}

/** The route the menu shows. Only live countries are ever set (the Route page enforces it). */
export const useMenuRoute = create<MenuRouteState>((set) => ({
  from: DEFAULT_FROM,
  to: DEFAULT_TO,
  setFrom: (from) => set({ from }),
  setTo: (to) => set({ to }),
}))
