'use client'

import { doc, onSnapshot } from 'firebase/firestore'
import { getFirebaseAuth, getFirestoreDb } from '@/lib/firebase'
import { inferAiClientKind } from '@/lib/desk/aiClientKind'
import {
  pairingUiFromStatuses,
  preferredAgentDoc,
} from '@/lib/agent/pairingStatus'
import { useRoutingAiStore } from '@/store/routingAi'

type AgentSnap = Record<string, unknown>

function applyDeskFromDocs(paga: AgentSnap | null, desk: AgentSnap | null) {
  const ui = pairingUiFromStatuses(paga?.status as string, desk?.status as string)
  const data = preferredAgentDoc(paga, desk) || {}
  const store = useRoutingAiStore.getState()

  if (ui === 'connected') {
    const status = String(data.status || 'active')
    const name = data.name == null ? null : String(data.name)
    const storedKind =
      data.clientKind === 'claude' ||
      data.clientKind === 'cursor' ||
      data.clientKind === 'chatgpt' ||
      data.clientKind === 'openclaw'
        ? data.clientKind
        : inferAiClientKind(name)
    store.setAiState('connected')
    store.setPairingExpiresAtMs(null)
    store.setAgentMeta({
      name,
      status: status === 'paused' ? 'paused' : 'active',
      connectedAtMs: data.connectedAtMs == null ? null : Number(data.connectedAtMs) || null,
      keySuffix: data.keySuffix == null ? null : String(data.keySuffix),
      clientKind: storedKind,
    })
    return
  }

  if (ui === 'waiting') {
    store.setAiState('waiting')
    const exp =
      data.pairingExpiresAtMs == null ? null : Number(data.pairingExpiresAtMs) || null
    store.setPairingExpiresAtMs(exp)
    return
  }

  store.setAiState('offered')
  store.setPairingExpiresAtMs(null)
  store.setLastPrompt(null)
  store.setAgentMeta({
    name: null,
    status: null,
    connectedAtMs: null,
    keySuffix: null,
    clientKind: 'unknown',
  })
}

/**
 * Map Firestore agent docs → routing AI UI state.
 * Canonical pairing is users/{uid}/paga/agent; desk/agent is the legacy mirror.
 * Either doc being active is Connected (old connect sheet or new Cursor page).
 */
export function subscribeDeskAgent(): () => void {
  const auth = getFirebaseAuth()
  let unsubPaga: (() => void) | null = null
  let unsubDesk: (() => void) | null = null

  const attach = (uid: string) => {
    unsubPaga?.()
    unsubDesk?.()
    const db = getFirestoreDb()
    let paga: AgentSnap | null = null
    let desk: AgentSnap | null = null
    let pagaReady = false
    let deskReady = false

    const flush = () => {
      if (!pagaReady && !deskReady) return
      applyDeskFromDocs(pagaReady ? paga : null, deskReady ? desk : null)
    }

    unsubPaga = onSnapshot(
      doc(db, 'users', uid, 'paga', 'agent'),
      (snap) => {
        paga = snap.exists() ? (snap.data() as AgentSnap) : null
        pagaReady = true
        flush()
      },
      (err) => {
        console.warn('[subscribeDeskAgent] paga', err)
        pagaReady = true
        flush()
      }
    )
    unsubDesk = onSnapshot(
      doc(db, 'users', uid, 'desk', 'agent'),
      (snap) => {
        desk = snap.exists() ? (snap.data() as AgentSnap) : null
        deskReady = true
        flush()
      },
      (err) => {
        console.warn('[subscribeDeskAgent]', err)
        deskReady = true
        flush()
      }
    )
  }

  const unsubAuth = auth.onAuthStateChanged((user) => {
    unsubPaga?.()
    unsubDesk?.()
    unsubPaga = null
    unsubDesk = null
    if (user?.uid) attach(user.uid)
  })

  return () => {
    unsubAuth()
    unsubPaga?.()
    unsubDesk?.()
  }
}
