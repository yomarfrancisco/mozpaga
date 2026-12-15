import { create } from 'zustand'

type HomeMenuSheetState = {
  isOpen: boolean
  open: () => void
  close: () => void
}

export const useHomeMenuSheet = create<HomeMenuSheetState>((set) => ({
  isOpen: false,
  open: () => set({ isOpen: true }),
  close: () => set({ isOpen: false }),
}))
