'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { Check, Copy } from 'lucide-react'
import { useDeskChromeStore } from '@/store/deskChrome'
import { useRoutingAiStore } from '@/store/routingAi'
import { useEarnAgentStore } from '@/store/earnAgent'
import { cancelDeskAiWaiting, copyDeskAiPrompt } from '@/lib/desk/copyDeskAiPrompt'
import { cancelVaultAiWaiting, copyVaultAiPrompt } from '@/lib/vault/copyVaultAiPrompt'
import { revokeDeskAgent } from '@/lib/desk/routingAgentClient'
import {
  revokeAgent,
  updateAgentMandate,
  createAgentPairing,
} from '@/lib/vault/earnAgentClient'
import { shortenSolanaAddress } from '@/lib/vault/solanaPayUrl'
import {
  isAgentConnected,
  isAgentWaiting,
  isVaultAllocateOn,
} from '@/lib/agent/agentConnection'
import ActionSheet from '@/components/ActionSheet'
import { CursorTile } from './AgentLogoStack'
import { displayAiClientName } from '@/lib/desk/aiClientKind'
import { DeskTypingDots } from './DeskTypingDots'
import styles from './AiConnectSheet.module.css'

type CopyPhase = 'idle' | 'preparing' | 'copied'

function CopyIcon() {
  return <Copy size={18} strokeWidth={2.2} aria-hidden />
}

/**
 * Cursor-first agent journey from the header button (same UI on every desk).
 * Connect Cursor → waiting (same sheet) → Your agent → Set limits.
 */
export function AiConnectSheet() {
  const chromeMode = useDeskChromeStore((s) => s.mode)
  const aiSheet = useRoutingAiStore((s) => s.aiSheet)
  const setAiSheet = useRoutingAiStore((s) => s.setAiSheet)
  const setPendingAgentReveal = useRoutingAiStore((s) => s.setPendingAgentReveal)
  const pendingAgentReveal = useRoutingAiStore((s) => s.pendingAgentReveal)
  const deskAiState = useRoutingAiStore((s) => s.aiState)
  const agentMeta = useRoutingAiStore((s) => s.agentMeta)
  const deskExpiresAtMs = useRoutingAiStore((s) => s.pairingExpiresAtMs)
  const disconnectDesk = useRoutingAiStore((s) => s.disconnect)
  const earnAgent = useEarnAgentStore((s) => s.agent)
  const setEarnAgent = useEarnAgentStore((s) => s.setAgent)
  const waitingPrompt = useEarnAgentStore((s) => s.waitingPrompt)
  const setWaiting = useEarnAgentStore((s) => s.setWaiting)

  const [offerPhase, setOfferPhase] = useState<CopyPhase>('idle')
  const [busy, setBusy] = useState(false)
  const [maxAlloc, setMaxAlloc] = useState('20000')
  const [cycleHours, setCycleHours] = useState('24')

  const connected = isAgentConnected({ deskAiState, earnAgent })
  const waiting = isAgentWaiting({ deskAiState, earnAgent, waitingPrompt })
  const allocateOn = isVaultAllocateOn(earnAgent)
  const pairingExpiresAtMs = earnAgent.pairingExpiresAtMs ?? deskExpiresAtMs
  const agentKind = agentMeta.clientKind === 'unknown' ? 'cursor' : agentMeta.clientKind
  const agentName = displayAiClientName(agentKind, agentMeta.name)

  const walletShort = earnAgent.agentWallet
    ? shortenSolanaAddress(earnAgent.agentWallet)
    : null

  // Pairing landed while waiting — or after the sheet was dismissed.
  useEffect(() => {
    if (!connected) return
    if (aiSheet === 'waiting' || aiSheet === 'offer' || pendingAgentReveal) {
      setAiSheet('agent')
      setPendingAgentReveal(false)
    }
  }, [connected, aiSheet, pendingAgentReveal, setAiSheet, setPendingAgentReveal])

  useEffect(() => {
    if (aiSheet === 'offer') setOfferPhase('idle')
    if (aiSheet === 'waiting') setOfferPhase('copied')
    if (aiSheet === 'limits') {
      setMaxAlloc(String(earnAgent.mandate.maxAllocationUsdc || 20000))
      setCycleHours(String(earnAgent.mandate.maxCommitmentHours || 24))
    }
  }, [aiSheet, earnAgent.mandate.maxAllocationUsdc, earnAgent.mandate.maxCommitmentHours])

  useEffect(() => {
    if (aiSheet !== 'waiting' && !waiting) return
    if (pairingExpiresAtMs == null) return
    const id = window.setInterval(() => {
      if (Date.now() >= pairingExpiresAtMs) {
        void (chromeMode === 'earn' ? cancelVaultAiWaiting() : cancelDeskAiWaiting())
        setPendingAgentReveal(false)
        setAiSheet('offer')
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [aiSheet, waiting, pairingExpiresAtMs, chromeMode, setAiSheet, setPendingAgentReveal])

  const copyPrompt = async (forceFresh?: boolean) => {
    if (chromeMode === 'earn') {
      return copyVaultAiPrompt({ forceFresh, advanceSheet: false })
    }
    return copyDeskAiPrompt({ forceFresh, advanceSheet: false })
  }

  const onCopy = async () => {
    if (offerPhase === 'preparing') return
    const firstCopy = offerPhase === 'idle' && aiSheet !== 'waiting'
    setOfferPhase('preparing')
    const result = await copyPrompt(firstCopy)
    if (!result.paired) {
      setOfferPhase(aiSheet === 'waiting' ? 'copied' : 'idle')
      return
    }
    setOfferPhase('copied')
    setPendingAgentReveal(true)
    if (result.upgraded || connected) {
      setPendingAgentReveal(false)
      setAiSheet('agent')
    } else {
      setAiSheet('waiting')
    }
  }

  const onDisconnect = async () => {
    if (busy) return
    setBusy(true)
    try {
      await Promise.all([revokeDeskAgent().catch(() => null), revokeAgent().catch(() => null)])
      disconnectDesk()
      setEarnAgent({
        ...earnAgent,
        status: 'none',
        name: null,
        keySuffix: null,
        agentWallet: null,
        agentWalletRegisteredAtMs: null,
      })
      setWaiting(null)
      setAiSheet('none')
    } finally {
      setBusy(false)
    }
  }

  const onApproveLimits = async () => {
    if (busy) return
    setBusy(true)
    try {
      await createAgentPairing()
      const next = await updateAgentMandate({
        maxAllocationUsdc: Math.max(0, Number(maxAlloc) || 0),
        maxCommitmentHours: Math.max(1, Number(cycleHours) || 24),
        redeemToWallet: earnAgent.agentWallet || earnAgent.mandate.redeemToWallet,
      })
      if (next) setEarnAgent(next)
      setAiSheet('agent')
    } finally {
      setBusy(false)
    }
  }

  const closeSheet = () => {
    if (busy || offerPhase === 'preparing') return
    setAiSheet('none')
  }

  const showConnect = aiSheet === 'offer' || aiSheet === 'waiting'
  const isWaiting = aiSheet === 'waiting' || offerPhase === 'copied'
  const copiedLook = isWaiting && offerPhase !== 'preparing'

  return (
    <ActionSheet
      open={aiSheet !== 'none'}
      onClose={closeSheet}
      title=""
      chrome="grab"
      size="compact"
      className="ai-connect-sheet"
    >
      <div className={styles.inner}>
        {showConnect ? (
          <>
            <div className={styles.logoBlock}>
              <CursorTile size={48} />
            </div>
            <h2 className={styles.titleLg}>Connect Cursor</h2>
            <p className={styles.body}>
              It watches rates and puts your USDC to work, within your limits.
            </p>
            <button
              type="button"
              className={[
                styles.primaryBtn,
                copiedLook ? styles.primaryBtnRest : '',
              ]
                .filter(Boolean)
                .join(' ')}
              disabled={offerPhase === 'preparing'}
              onClick={() => void onCopy()}
            >
              {copiedLook ? (
                <Check className={styles.copyCheck} strokeWidth={2.8} aria-hidden />
              ) : (
                <CopyIcon />
              )}
              {offerPhase === 'preparing'
                ? 'Preparing…'
                : copiedLook
                  ? 'Copied'
                  : 'Copy prompt'}
            </button>
            {isWaiting ? (
              <p className={styles.waitLine}>
                <DeskTypingDots label="Waiting for Cursor" />
                <span>Waiting for Cursor</span>
              </p>
            ) : (
              <p className={styles.hint}>Paste it in Cursor to connect.</p>
            )}
          </>
        ) : null}

        {aiSheet === 'agent' ? (
          <>
            <span className={styles.agentAvatarOuter}>
              <span className={styles.agentAvatarWrap}>
                <Image
                  src="/assets/agents/cursor.png"
                  alt=""
                  width={50}
                  height={50}
                  className={styles.agentCursorLogo}
                  unoptimized
                />
              </span>
              <span className={styles.agentDot} aria-hidden />
            </span>
            <h2 className={styles.titleLg}>Your agent</h2>
            <p className={styles.statusLine}>
              <span className={styles.connectedMark}>
                <span className={styles.greenDot} aria-hidden />
                Connected
              </span>
              <span className={styles.statusVia}> · {agentName}</span>
            </p>

            <ul className={styles.scopeList} aria-label="Permissions">
              <li className={styles.scopeRow}>
                <span className={styles.scopeName}>Read</span>
                <span className={styles.scopeHint}>rates, your payments</span>
                <span className={styles.scopeOn}>On</span>
              </li>
              <li className={styles.scopeRow}>
                <span className={styles.scopeName}>Allocate USDC</span>
                <span className={styles.scopeHint}>within your limits</span>
                <span className={allocateOn ? styles.scopeOn : styles.scopeOff}>
                  {allocateOn ? 'On' : 'Off'}
                </span>
              </li>
              <li className={styles.scopeRow}>
                <span className={styles.scopeName}>Send payouts</span>
                <span className={styles.scopeHint}>agents never do</span>
                <span className={styles.scopeNever}>Never</span>
              </li>
            </ul>

            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy}
              onClick={() => setAiSheet('limits')}
            >
              {allocateOn ? 'Edit limits' : 'Unlock vault'}
            </button>
            <button
              type="button"
              className={styles.quietLink}
              disabled={busy}
              onClick={() => void onDisconnect()}
            >
              Disconnect
            </button>
          </>
        ) : null}

        {aiSheet === 'limits' ? (
          <>
            <h2 className={styles.titleLg}>Set limits</h2>
            <p className={styles.body}>
              Your agent can allocate USDC from your vault up to these limits. Withdrawals only go
              back to your wallet.
            </p>
            <div className={styles.limitsList}>
              <label className={styles.limitRow}>
                <span className={styles.limitLabel}>Most it can allocate</span>
                <input
                  className={styles.limitInput}
                  value={maxAlloc}
                  onChange={(e) => setMaxAlloc(e.target.value.replace(/[^\d.]/g, ''))}
                  inputMode="decimal"
                  aria-label="Most it can allocate"
                />
              </label>
              <label className={styles.limitRow}>
                <span className={styles.limitLabel}>Each cycle</span>
                <span className={styles.limitValue}>
                  within{' '}
                  <input
                    className={styles.limitInline}
                    value={cycleHours}
                    onChange={(e) => setCycleHours(e.target.value.replace(/[^\d]/g, ''))}
                    inputMode="numeric"
                    aria-label="Cycle hours"
                  />{' '}
                  h
                </span>
              </label>
              <div className={styles.limitRow}>
                <span className={styles.limitLabelCol}>
                  <span className={styles.limitLabel}>Agent wallet</span>
                  <span className={styles.limitHint}>From Cursor</span>
                </span>
                <span className={styles.limitValue}>
                  {walletShort || 'Sign in Earn to register'}
                </span>
              </div>
            </div>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy}
              onClick={() => void onApproveLimits()}
            >
              {busy ? 'Saving…' : 'Approve'}
            </button>
            <button
              type="button"
              className={styles.quietLink}
              disabled={busy}
              onClick={() => setAiSheet('agent')}
            >
              Not now
            </button>
          </>
        ) : null}
      </div>
    </ActionSheet>
  )
}
