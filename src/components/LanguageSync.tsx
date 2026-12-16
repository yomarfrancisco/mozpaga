'use client'

import { useEffect } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { useAppLanguage } from '@/store/useAppLanguage'

/**
 * The app language lives on the device. Server-sent texts (the payout SMS) need it
 * too, so keep a copy on `users/{uid}.language`:
 *  - when the user changes the language in the app: write it;
 *  - on sign-in: write the device language only if the account has none yet
 *    (never overwrite a choice already saved, e.g. from another device).
 * Best effort: a failed write changes nothing for the user.
 */
export default function LanguageSync() {
  useEffect(() => {
    let uid: string | null = null
    let lastWritten: string | null = null

    const write = async (language: string) => {
      if (!uid || lastWritten === language) return
      try {
        await setDoc(doc(getFirestoreDb(), 'users', uid), { language }, { merge: true })
        lastWritten = language
      } catch (err) {
        console.warn('[language] sync failed', err)
      }
    }

    const unsubAuth = onAuthStateChanged(getFirebaseAuth(), async (user) => {
      uid = user?.uid ?? null
      lastWritten = null
      if (!uid) return
      try {
        const snap = await getDoc(doc(getFirestoreDb(), 'users', uid))
        const saved = snap.exists() ? snap.data()?.language : undefined
        if (saved === 'en' || saved === 'pt') {
          lastWritten = saved
        } else {
          await write(useAppLanguage.getState().language)
        }
      } catch (err) {
        console.warn('[language] initial sync failed', err)
      }
    })

    let prev = useAppLanguage.getState().language
    const unsubStore = useAppLanguage.subscribe((state) => {
      if (state.language === prev) return
      prev = state.language
      void write(state.language)
    })

    return () => {
      unsubAuth()
      unsubStore()
    }
  }, [])

  return null
}
