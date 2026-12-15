import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export type AppLanguage = 'en' | 'pt'

type AppLanguageState = {
  language: AppLanguage
  setLanguage: (language: AppLanguage) => void
}

export function appLanguageLabel(language: AppLanguage): string {
  return language === 'pt' ? 'Português' : 'English'
}

export const useAppLanguage = create<AppLanguageState>()(
  persist(
    (set) => ({
      language: 'en',
      setLanguage: (language) => set({ language }),
    }),
    {
      name: 'paga-app-language',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ language: s.language }),
    }
  )
)
