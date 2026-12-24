'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useDeskChromeStore } from '@/store/deskChrome'
import { useAppLanguage } from '@/store/useAppLanguage'
import { profileCopy } from '@/lib/menu/profileCopy'
import { PHANTOM_INSTALL_URL } from '@/lib/vault/unlockVaultInPhantom'
import { phantomProviderAvailable } from '@/lib/vault/phantomSiws'
import { useRoutingAiStore } from '@/store/routingAi'
import { useEarnAgentStore } from '@/store/earnAgent'
import { cancelDeskAiWaiting, copyDeskAiPrompt } from '@/lib/desk/copyDeskAiPrompt'
import { cancelVaultAiWaiting, copyVaultAiPrompt } from '@/lib/vault/copyVaultAiPrompt'
import {
  isAgentConnected,
  isAgentWaiting,
  isVaultAllocateOn,
} from '@/lib/agent/agentConnection'
import styles from './CursorMenuPage.module.css'

const CURSOR_ICON = '/assets/agents/cursor.png'

type Props = {
  /** False while the page is off screen (keeps buttons out of the tab order). */
  active: boolean
  onBack: () => void
  /** "Unlock vault": hand over to Phantom. */
  onUnlock: () => void | Promise<void>
  /** "Go to vault": open the vault on the Earn desk. */
  onGoToVault: () => void
  /** "Disconnect": the menu asks to confirm, then disconnects. */
  onDisconnect: () => void
  backIcon: React.ReactNode
  /** Desktop wide pop-up: two-part layout, no inner header. */
  wide?: boolean
  appName?: string
  appIcon?: string
}

type View = 'connect' | 'copied' | 'vaultNext' | 'unlocked'

function CopyIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="8" y="8" width="12" height="12" rx="2.5" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </svg>
  )
}

function TickIcon({ size = 17, stroke = 3 }: { size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12l5 5 9-10" />
    </svg>
  )
}

/**
 * The Cursor page of the profile menu (boards 103.4–103.7): one dark headline tile, content,
 * then the main button. Four states, all derived from the live agent stores, so the page moves
 * on by itself when Cursor connects.
 */
export default function CursorMenuPage({
  active,
  onBack,
  onUnlock,
  onGoToVault,
  onDisconnect,
  backIcon,
  wide = false,
  appName = 'Cursor',
  appIcon = CURSOR_ICON,
}: Props) {
  const chromeMode = useDeskChromeStore((s) => s.mode)
  const deskAiState = useRoutingAiStore((s) => s.aiState)
  const deskExpiresAtMs = useRoutingAiStore((s) => s.pairingExpiresAtMs)
  const earnAgent = useEarnAgentStore((s) => s.agent)
  const waitingPrompt = useEarnAgentStore((s) => s.waitingPrompt)

  const [preparing, setPreparing] = useState(false)
  const [copyFailed, setCopyFailed] = useState(false)
  const [unlocking, setUnlocking] = useState(false)
  const language = useAppLanguage((s) => s.language)
  const [desktopUnlock, setDesktopUnlock] = useState(false)
  const [phantomReady, setPhantomReady] = useState(false)

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1200px)')
    const sync = () => {
      setDesktopUnlock(mq.matches)
      setPhantomReady(phantomProviderAvailable())
    }
    sync()
    mq.addEventListener('change', sync)
    window.addEventListener('focus', sync)
    return () => {
      mq.removeEventListener('change', sync)
      window.removeEventListener('focus', sync)
    }
  }, [])

  const pt = language === 'pt'
  const copy = profileCopy(language)
  const needsPhantomInstall = desktopUnlock && !phantomReady
  const vaultLine = !desktopUnlock
    ? 'Unlock it from Phantom’s browser.'
    : phantomReady
      ? pt
        ? 'Desbloqueie com a Phantom.'
        : 'Unlock it with Phantom.'
      : pt
        ? 'Instale a Phantom para desbloquear o seu cofre.'
        : 'Install Phantom to unlock your vault.'
  const unlockLabel = needsPhantomInstall
    ? pt
      ? 'Instalar a Phantom'
      : 'Install Phantom'
    : copy.unlockVault

  const connected = isAgentConnected({ deskAiState, earnAgent })
  const waiting = isAgentWaiting({ deskAiState, earnAgent, waitingPrompt })
  const allocateOn = isVaultAllocateOn(earnAgent)
  const pairingExpiresAtMs = earnAgent.pairingExpiresAtMs ?? deskExpiresAtMs

  const view: View = connected ? (allocateOn ? 'unlocked' : 'vaultNext') : waiting ? 'copied' : 'connect'

  // A pairing code that ran out goes back to "Connect Cursor".
  useEffect(() => {
    if (view !== 'copied' || pairingExpiresAtMs == null) return
    const id = window.setInterval(() => {
      if (Date.now() >= pairingExpiresAtMs) {
        void (chromeMode === 'earn' ? cancelVaultAiWaiting() : cancelDeskAiWaiting())
      }
    }, 1000)
    return () => window.clearInterval(id)
  }, [view, pairingExpiresAtMs, chromeMode])

  useEffect(() => {
    if (view === 'connect') setCopyFailed(false)
  }, [view])

  const onCopy = async () => {
    if (preparing) return
    setPreparing(true)
    try {
      const firstCopy = view === 'connect'
      const opts = { forceFresh: firstCopy, advanceSheet: false }
      const result = await (chromeMode === 'earn' ? copyVaultAiPrompt(opts) : copyDeskAiPrompt(opts))
      setCopyFailed(result.paired ? !result.copied : false)
    } finally {
      setPreparing(false)
    }
  }

  const onUnlockClick = async () => {
    if (unlocking) return
    setUnlocking(true)
    try {
      await onUnlock()
    } finally {
      setUnlocking(false)
    }
  }

  const copiedLook = view === 'copied' && !copyFailed && !preparing

  const named = (text: string) => text.replace(/Cursor/g, appName)

  const pill =
    view === 'connect' ? (
      <span className={styles.pill}>
        <span className={styles.pillMuted}>{wide ? copy.notConnected : 'Not connected'}</span>
      </span>
    ) : view === 'copied' ? (
      <span className={styles.pill}>
        <span className={styles.dots} aria-hidden>
          <span style={{ background: 'rgba(255,255,255,.35)' }} />
          <span style={{ background: 'rgba(255,255,255,.65)' }} />
          <span style={{ background: '#fff' }} />
        </span>
        <span className={styles.pillWaiting}>{wide ? copy.waiting : 'Waiting'}</span>
      </span>
    ) : (
      <span className={styles.pill}>
        <span className={styles.greenDot} aria-hidden />
        <span>{wide ? copy.connected : 'Connected'}</span>
      </span>
    )

  const headline =
    view === 'connect'
      ? {
          title: named(wide ? copy.connectTitle : 'Connect Cursor.'),
          line: wide ? copy.connectLine : 'It watches rates and puts your USDC to work, within your limits.',
        }
      : view === 'copied'
        ? {
            title: named(wide ? copy.pasteTitle : 'Now paste it in Cursor.'),
            line: wide ? copy.pasteLine : 'This page updates when it connects.',
          }
        : view === 'vaultNext'
          ? {
              title: named(wide ? copy.connectedTitle : 'Cursor is connected.'),
              line: wide ? copy.connectedLine : 'It can see rates and your payments.',
            }
          : {
              title: named(wide ? copy.atWorkTitle : 'Cursor is at work.'),
              line: wide ? copy.atWorkLine : 'It reads, and allocates within your limits.',
            }

  const tabIndex = active ? 0 : -1

  if (wide) {
    return (
      <div className={styles.wideLayout}>
        <div className={`${styles.hero} ${styles.heroWide}`}>
          <div className={styles.heroTop}>
            <span className={`${styles.appIcon} ${styles.appIconWide}`}>
              <Image src={appIcon} alt="" width={88} height={88} className={styles.appIconImgWide} unoptimized />
            </span>
            {pill}
          </div>
          <div>
            <span className={`${styles.headline} ${styles.headlineWide}`}>{headline.title}</span>
            <span className={`${styles.headlineLine} ${styles.headlineLineWide}`}>{headline.line}</span>
          </div>
        </div>

        <div className={styles.wideSide}>
          {view === 'connect' || view === 'copied' ? (
            <>
              <div className={styles.wideSteps}>
                <div className={`${styles.tile} ${styles.tileWide}`}>
                  <span className={styles.tileLabel}>{copy.read}</span>
                  <div>
                    <span className={styles.tileValue}>{copy.readValue}</span>
                    <span className={styles.tileHint}>{copy.readHint}</span>
                  </div>
                </div>
                <div className={`${styles.tile} ${styles.tileWide}`}>
                  <span className={styles.tileLabel}>{copy.allocate}</span>
                  <div>
                    <span className={`${styles.tileValue} ${styles.tileValueOff}`}>{copy.allocateOff}</span>
                    <span className={styles.tileHint}>{copy.allocateHint}</span>
                  </div>
                </div>
                <div className={`${styles.tile} ${styles.tileWide}`}>
                  <span className={styles.tileLabel}>{copy.payouts}</span>
                  <div>
                    <span className={`${styles.tileValue} ${styles.tileValueOff}`}>{copy.payoutsNever}</span>
                    <span className={styles.tileHint}>{copy.payoutsHint}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className={`${styles.primary} ${styles.primaryWide} ${copiedLook ? styles.primaryRest : ''}`}
                onClick={() => void onCopy()}
                tabIndex={tabIndex}
                aria-label={copiedLook ? `${copy.copied}. ${copy.copyPrompt}` : copy.copyPrompt}
              >
                {copiedLook ? <TickIcon /> : <CopyIcon />}
                {preparing ? copy.preparing : copiedLook ? copy.copied : copy.copyPrompt}
              </button>
            </>
          ) : view === 'vaultNext' ? (
            <>
              <div className={`${styles.wide} ${styles.wideLilac} ${styles.vaultWide}`}>
                <span className={styles.tileLabel}>{copy.nextVault}</span>
                <div>
                  <span className={`${styles.wideValue} ${styles.vaultValueWide}`}>{copy.openPhantom}</span>
                  {needsPhantomInstall ? (
                    <a className={`${styles.wideLine} ${styles.vaultLineWide}`} href={PHANTOM_INSTALL_URL} target="_blank" rel="noopener noreferrer">
                      {vaultLine}
                    </a>
                  ) : (
                    <span className={`${styles.wideLine} ${styles.vaultLineWide}`}>{vaultLine}</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                className={`${styles.primary} ${styles.primaryWide}`}
                disabled={unlocking}
                onClick={() => void onUnlockClick()}
                tabIndex={tabIndex}
              >
                {unlockLabel}
              </button>
              <button type="button" className={`${styles.disconnect} ${styles.disconnectWide}`} onClick={onDisconnect} tabIndex={tabIndex}>
                {copy.disconnect}
              </button>
            </>
          ) : (
            <>
              <div className={`${styles.wide} ${styles.vaultWide}`}>
                <div className={styles.wideTop}>
                  <span className={styles.tileLabel}>{copy.yourVault}</span>
                  <span className={styles.greenTick}>
                    <TickIcon size={13} />
                  </span>
                </div>
                <div>
                  <span className={`${styles.wideValue} ${styles.vaultValueWide}`}>{copy.unlocked}</span>
                  <span className={`${styles.wideLine} ${styles.vaultLineWide}`}>{named(copy.unlockedLine)}</span>
                </div>
              </div>
              <button
                type="button"
                className={`${styles.primary} ${styles.primaryWide}`}
                onClick={onGoToVault}
                tabIndex={tabIndex}
              >
                {copy.goToVault}
              </button>
              <button type="button" className={`${styles.disconnect} ${styles.disconnectWide}`} onClick={onDisconnect} tabIndex={tabIndex}>
                {copy.disconnect}
              </button>
            </>
          )}
        </div>
      </div>
    )
  }

  return (
    <>
      <div className={styles.header}>
        <button type="button" className={styles.back} aria-label="Back" onClick={onBack} tabIndex={tabIndex}>
          {backIcon}
        </button>
        <h2 className={styles.title}>Cursor</h2>
      </div>

      <div className={styles.hero}>
        <div className={styles.heroTop}>
          <span className={styles.appIcon}>
            <Image src={CURSOR_ICON} alt="" width={46} height={46} className={styles.appIconImg} unoptimized />
          </span>
          {pill}
        </div>
        <div>
          <span className={styles.headline}>{headline.title}</span>
          <span className={styles.headlineLine}>{headline.line}</span>
        </div>
      </div>

      {view === 'connect' || view === 'copied' ? (
        <div className={styles.tiles}>
          <div className={styles.tile}>
            <span className={styles.tileLabel}>Read</span>
            <div>
              <span className={styles.tileValue}>Yes</span>
              <span className={styles.tileHint}>rates, history</span>
            </div>
          </div>
          <div className={styles.tile}>
            <span className={styles.tileLabel}>Allocate</span>
            <div>
              <span className={`${styles.tileValue} ${styles.tileValueOff}`}>Off</span>
              <span className={styles.tileHint}>until unlocked</span>
            </div>
          </div>
          <div className={styles.tile}>
            <span className={styles.tileLabel}>Payouts</span>
            <div>
              <span className={`${styles.tileValue} ${styles.tileValueOff}`}>Never</span>
              <span className={styles.tileHint}>agents can’t</span>
            </div>
          </div>
        </div>
      ) : view === 'vaultNext' ? (
        <div className={`${styles.wide} ${styles.wideLilac}`}>
          <span className={styles.tileLabel}>Next, your vault</span>
          <div>
            <span className={styles.wideValue}>Open in Phantom</span>
            {needsPhantomInstall ? (
              <a className={styles.wideLine} href={PHANTOM_INSTALL_URL} target="_blank" rel="noopener noreferrer">
                {vaultLine}
              </a>
            ) : (
              <span className={styles.wideLine}>{vaultLine}</span>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.wide}>
          <div className={styles.wideTop}>
            <span className={styles.tileLabel}>Your vault</span>
            <span className={styles.greenTick}>
              <TickIcon size={13} />
            </span>
          </div>
          <div>
            <span className={styles.wideValue}>Unlocked</span>
            <span className={styles.wideLine}>Cursor can allocate your USDC.</span>
          </div>
        </div>
      )}

      <div className={styles.bottom}>
        {view === 'connect' || view === 'copied' ? (
          <>
            <button
              type="button"
              className={`${styles.primary} ${copiedLook ? styles.primaryRest : ''}`}
              onClick={() => void onCopy()}
              tabIndex={tabIndex}
              aria-label={copiedLook ? 'Copied. Tap to copy again' : 'Copy prompt'}
            >
              {copiedLook ? <TickIcon /> : <CopyIcon />}
              {preparing ? 'Preparing…' : copiedLook ? 'Copied' : 'Copy prompt'}
            </button>
            <div className={styles.caption} />
          </>
        ) : (
          <>
            <button
              type="button"
              className={styles.primary}
              disabled={unlocking}
              onClick={() => (view === 'vaultNext' ? void onUnlockClick() : onGoToVault())}
              tabIndex={tabIndex}
            >
              {view === 'vaultNext' ? unlockLabel : 'Go to vault'}
            </button>
            <button type="button" className={styles.disconnect} onClick={onDisconnect} tabIndex={tabIndex}>
              Disconnect
            </button>
          </>
        )}
      </div>
    </>
  )
}
