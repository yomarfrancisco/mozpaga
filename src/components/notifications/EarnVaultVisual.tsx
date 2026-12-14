'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { formatCardTopline } from '@/lib/formatCurrency'
import { checkUsdcSupplyRequest } from '@/lib/vault/supplyUsdcClient'
import { useVaultStore, type VaultPosition } from '@/store/vault'
import { useSupplyUsdcSheet } from '@/store/useSupplyUsdcSheet'
import { homeEarnExpectedUsdRaw } from '@/lib/vault/deliveryNote'
import { formatDeskMajorZar, formatEarnCardMajorUsd } from '@/lib/desk/deskMoneyFormat'
import { useFxRates } from '@/lib/exchangeRates/useFxRates'
import { usdToZar } from '@/lib/mznZar'
import { usePhantomSaLocale } from '@/lib/vault/phantomSaLocale'
import { useEarnAgentStore } from '@/store/earnAgent'
import { isVaultCardAgentMode } from '@/lib/vault/vaultCardAgentMode'
import { getFirebaseAuth } from '@/lib/firebase'
import {
  formatPhantomUpdatedClock,
  readLastKnownPhantom,
  writeLastKnownPhantom,
  type LastKnownPhantomSnapshot,
} from '@/lib/vault/lastKnownPhantom'
import { ManageAgent } from './ManageAgent'
import {
  EarnVaultRatePanel,
  type PhantomRateCacheDisplay,
} from './EarnVaultRatePanel'
import { DeskTypingDots } from './DeskTypingDots'
import { SpeakerAvatar } from './SpeakerAvatar'
import {
  CountryFlag,
  FLAG_MZ,
  FLAG_ZA,
  ICON_USDC,
} from './DeskCorridorFlags'
import {
  RATE_PANEL_MIN_USDC,
  buildRatePanelModel,
  earnOnBase,
  formatApproxUsd,
  formatApproxZar,
  formatEarnBalanceUsd,
  formatEarnBalanceZar,
  formatRatePct,
} from '@/lib/vault/ratePanel'
import { prefersReducedMotion } from '@/lib/deskSnap'
import { useConnectivityStore } from '@/store/connectivity'
import '@/lib/desk/deskVideoTile.css'
import styles from './EarnVaultVisual.module.css'

const VAULT_TILE_VIDEO = '/assets/vault-tile-skyline.mp4'
const VAULT_TILE_POSTER = '/assets/vault-tile-skyline-poster.jpg'
const VAULT_TILE_BASE = '#82867F'
const PHANTOM_WAIT_MS = 8000
const SIGNUP_READY_SKIP_MS = 150
const REWARDS_FLASH_BASELINE_KEY = 'earnRewardsFlashBaseline'

function formatVaultMajor(amount: number): string {
  const n = Math.max(0, Number(amount) || 0)
  const { major, cents } = formatCardTopline(n)
  return cents != null ? `$${major}.${cents}` : `$${major}`
}

function formatSpacedInt(n: number): string {
  return String(Math.round(Math.max(0, Number(n) || 0))).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ' '
  )
}

function formatUsdcCount(amount: number): string {
  const n = Math.max(0, Number(amount) || 0)
  if (n < 0.01) return '0 USDC'
  if (n >= 999.995) return `${formatSpacedInt(n)} USDC`
  return `${n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).replace(/,/g, ' ')} USDC`
}

/** Same major as the home Rewards card, with + to mark earn as separate from vault supply. */
function formatHomeRewardsMajor(amount: number, asZar: boolean): string {
  if (asZar) {
    return `+${formatDeskMajorZar(amount)}`
  }
  const { major, cents } = formatEarnCardMajorUsd(amount)
  const dollars = cents != null ? `$${major}.${cents}` : `$${major}`
  return `+${dollars}`
}

function canPlaySkylineVideo(online: boolean): boolean {
  if (typeof window === 'undefined') return false
  if (!online) return false
  if (prefersReducedMotion()) return false
  const nav = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }
  if (nav.connection?.saveData) return false
  const et = nav.connection?.effectiveType
  if (et === 'slow-2g' || et === '2g') return false
  return true
}

function SkylineVaultVideo({
  intersectRoot,
}: {
  intersectRoot: RefObject<HTMLElement | null>
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const mountAtRef = useRef(Date.now())
  const online = useConnectivityStore((s) => s.online)
  const [wantVideo, setWantVideo] = useState(false)
  const [posterReady, setPosterReady] = useState(false)
  const [videoReady, setVideoReady] = useState(false)
  const [instant, setInstant] = useState(false)
  const [inView, setInView] = useState(true)
  const mountVideo = wantVideo && posterReady

  useEffect(() => {
    const sync = () => setWantVideo(canPlaySkylineVideo(online))
    sync()
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [online])

  useEffect(() => {
    let cancelled = false
    const img = new window.Image()
    img.onload = () => {
      if (!cancelled) setPosterReady(true)
    }
    img.src = VAULT_TILE_POSTER
    if (img.complete && img.naturalWidth > 0) setPosterReady(true)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const root = intersectRoot.current
    if (!root) return
    const obs = new IntersectionObserver(
      ([entry]) => setInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.12 }
    )
    obs.observe(root)
    return () => obs.disconnect()
  }, [intersectRoot])

  useEffect(() => {
    if (!mountVideo) {
      setVideoReady(false)
      return
    }
    const el = videoRef.current
    if (!el) return
    let cancelled = false
    const markReady = () => {
      if (cancelled) return
      const elapsed = Date.now() - mountAtRef.current
      setVideoReady(true)
      if (elapsed <= SIGNUP_READY_SKIP_MS) setInstant(true)
      el.muted = true
      void el.play().catch(() => {})
    }
    if (el.readyState >= 4) {
      markReady()
      return
    }
    el.addEventListener('canplaythrough', markReady)
    return () => {
      cancelled = true
      el.removeEventListener('canplaythrough', markReady)
    }
  }, [mountVideo])

  useEffect(() => {
    if (!mountVideo || !videoReady) return
    const el = videoRef.current
    if (!el) return
    el.muted = true
    if (inView && online) {
      void el.play().catch(() => {})
    } else {
      el.pause()
    }
  }, [mountVideo, videoReady, inView, online])

  const showShimmer = !posterReady && online && !instant
  const posterVisible = posterReady || instant
  const videoVisible = mountVideo && videoReady

  return (
    <>
      <div
        className={styles.videoBase}
        style={{ background: VAULT_TILE_BASE }}
        aria-hidden
      />
      {showShimmer ? <div className={styles.videoShimmer} aria-hidden /> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={VAULT_TILE_POSTER}
        alt=""
        className={[
          styles.videoMedia,
          styles.videoPoster,
          posterVisible ? styles.videoLayerIn : '',
          instant ? styles.videoLayerInstant : '',
        ]
          .filter(Boolean)
          .join(' ')}
        draggable={false}
      />
      {mountVideo ? (
        <video
          ref={videoRef}
          className={[
            styles.videoMedia,
            styles.videoEl,
            videoVisible ? styles.videoLayerIn : '',
            instant ? styles.videoLayerInstant : '',
          ]
            .filter(Boolean)
            .join(' ')}
          src={VAULT_TILE_VIDEO}
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-hidden
        />
      ) : null}
    </>
  )
}

export function earnVaultTitle(position: VaultPosition): string {
  const supplied = Math.max(0, Number(position.suppliedUsdc) || 0)
  return supplied > 0
    ? `${formatVaultMajor(supplied)} in your vault.`
    : '$0.00 in your vault.'
}

export function earnVaultSentence(position: VaultPosition): string {
  const used = Math.max(0, Number(position.usedUsdc) || Number(position.committedUsdc) || 0)
  const available = Math.max(
    0,
    Number(position.withdrawableNowUsd) || Math.max(0, Number(position.suppliedUsdc) - used)
  )
  return used > 0
    ? `${formatVaultMajor(used)} is funding deliveries. ${formatVaultMajor(available)} is available to withdraw.`
    : 'Your agent deposits USDC to fund deliveries.'
}

function pickPhantomPosition(
  position: VaultPosition
): LastKnownPhantomSnapshot['position'] {
  return {
    suppliedUsdc: position.suppliedUsdc,
    usedUsdc: position.usedUsdc,
    withdrawableNowUsd: position.withdrawableNowUsd,
    committedUsdc: position.committedUsdc,
    expectedEarnedUsd: position.expectedEarnedUsd,
    earnedUsdToday: position.earnedUsdToday,
    lockedRatePct: position.lockedRatePct,
    notePhase: position.notePhase,
  }
}

export function EarnVaultVisual(_props?: {
  onSupply?: () => Promise<void> | void
  onWithdraw?: () => void
}) {
  const position = useVaultStore((s) => s.position)
  const hydrated = useVaultStore((s) => s.hydrated)
  const setPendingSupply = useVaultStore((s) => s.setPendingSupply)
  const online = useConnectivityStore((s) => s.online)
  const tileRef = useRef<HTMLDivElement>(null)
  const [uid, setUid] = useState<string | null>(null)
  const [phantomCache, setPhantomCache] = useState<LastKnownPhantomSnapshot | null>(null)
  const [waitExpired, setWaitExpired] = useState(false)
  const [messagePop, setMessagePop] = useState(false)
  const [freshCrossfade, setFreshCrossfade] = useState(false)
  const hadStaleRef = useRef(false)
  const wroteHydratedRef = useRef(false)
  const closeSupplySheet = useSupplyUsdcSheet((s) => s.close)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [rewardsFlash, setRewardsFlash] = useState<'up' | 'down' | null>(null)
  const [rewardsFlashNonce, setRewardsFlashNonce] = useState(0)
  const rewardsMetricRef = useRef(0)
  const rewardsSeenRef = useRef(false)
  const { rates: fxRates } = useFxRates(['USD'], { refreshMs: 60_000 })
  const phantomSaLocale = usePhantomSaLocale()
  const manageOpen = useEarnAgentStore((s) => s.manageOpen)
  const setManageOpen = useEarnAgentStore((s) => s.setManageOpen)
  const agent = useEarnAgentStore((s) => s.agent)
  const agentMode = isVaultCardAgentMode({ earnAgent: agent })

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    const auth = getFirebaseAuth()
    const syncUid = () => setUid(auth.currentUser?.uid ?? null)
    syncUid()
    return auth.onAuthStateChanged(() => syncUid())
  }, [])

  useEffect(() => {
    wroteHydratedRef.current = false
    if (!uid) {
      setPhantomCache(null)
      return
    }
    setPhantomCache(readLastKnownPhantom(uid))
  }, [uid])

  useEffect(() => {
    const id = window.setTimeout(() => setWaitExpired(true), PHANTOM_WAIT_MS)
    return () => window.clearTimeout(id)
  }, [])

  const hasCache = Boolean(phantomCache)
  const staleFromCache = hasCache && !hydrated
  const numbersReady = hydrated || hasCache
  const showTilePlaceholders = !hydrated && !hasCache
  const skelPulse =
    showTilePlaceholders && !waitExpired && online && !prefersReducedMotion()
  const messageReady = numbersReady

  useEffect(() => {
    if (staleFromCache) hadStaleRef.current = true
    if (hydrated && hadStaleRef.current) setFreshCrossfade(true)
  }, [hydrated, staleFromCache])

  useEffect(() => {
    if (hasCache) setMessagePop(true)
    else if (messageReady) setMessagePop(true)
  }, [hasCache, messageReady])

  useEffect(() => {
    if (!position.pendingSupply?.id) return
    let cancelled = false
    const tick = async () => {
      try {
        const res = await checkUsdcSupplyRequest(position.pendingSupply!.id)
        if (cancelled) return
        if (res.status === 'confirmed') {
          setPendingSupply(null)
          closeSupplySheet()
        }
      } catch {
        /* keep waiting */
      }
    }
    void tick()
    const t = window.setInterval(() => void tick(), 2500)
    return () => {
      cancelled = true
      window.clearInterval(t)
    }
  }, [position.pendingSupply, setPendingSupply, closeSupplySheet])

  const supplied = Math.max(0, Number(position.suppliedUsdc) || 0)
  const homeRewardsUsd = homeEarnExpectedUsdRaw(position)
  // Accrued rewards only — projected daily earn must not fill this on day 1.
  const accruedRewardsUsd = Math.max(
    0,
    Number(position.expectedEarnedUsd) || Number(position.earnedUsdToday) || 0
  )
  const liveUsdPerZar =
    typeof fxRates?.rates?.USD === 'number' && fxRates.rates.USD > 0
      ? fxRates.rates.USD
      : 0
  const rewardsZar = usdToZar(homeRewardsUsd, liveUsdPerZar)
  const suppliedZar = usdToZar(supplied, liveUsdPerZar)
  const rewardsMetric = phantomSaLocale ? rewardsZar : homeRewardsUsd
  rewardsMetricRef.current = rewardsMetric
  const vaultMajorLabel = phantomSaLocale
    ? formatDeskMajorZar(suppliedZar)
    : formatVaultMajor(supplied)
  const rewardsMajorLabel = formatHomeRewardsMajor(
    phantomSaLocale ? rewardsZar : homeRewardsUsd,
    phantomSaLocale
  )
  const showRewards = accruedRewardsUsd > 0.005
  const hasSupply = supplied > 0.005

  const rateModel = useMemo(
    () =>
      buildRatePanelModel({
        position,
        nowMs,
        history: [],
        deskCycles: [],
        liveUseSamples: [],
      }),
    [position, nowMs]
  )
  const earn24 = earnOnBase(rateModel.estimateBaseUsdc, rateModel.dailyReturnPct)
  const minZar = usdToZar(RATE_PANEL_MIN_USDC, liveUsdPerZar)
  const depositLabel = phantomSaLocale
    ? formatEarnBalanceZar(minZar, false)
    : formatEarnBalanceUsd(RATE_PANEL_MIN_USDC, false)
  const earn24Label = phantomSaLocale
    ? formatApproxZar(usdToZar(earn24, liveUsdPerZar))
    : formatApproxUsd(earn24)
  const rateLabel = formatRatePct(rateModel.dailyReturnPct)
  const subLine = agentMode
    ? `${formatUsdcCount(supplied)} · agent wallet`
    : `${formatUsdcCount(supplied)} · ${rateLabel} today`

  useEffect(() => {
    if (!showRewards) {
      rewardsSeenRef.current = false
      setRewardsFlash(null)
      return
    }
    const current = rewardsMetricRef.current
    if (!rewardsSeenRef.current) {
      rewardsSeenRef.current = true
      try {
        window.sessionStorage.setItem(REWARDS_FLASH_BASELINE_KEY, String(current))
      } catch {
        /* ignore */
      }
      return
    }
    let prev: number | null = null
    try {
      const raw = window.sessionStorage.getItem(REWARDS_FLASH_BASELINE_KEY)
      if (raw != null && raw !== '') {
        const n = Number(raw)
        if (Number.isFinite(n)) prev = n
      }
    } catch {
      /* ignore */
    }
    let direction: 'up' | 'down' | null = null
    if (prev != null && current < prev - 0.01) direction = 'down'
    else if (prev != null && current > prev + 0.01) direction = 'up'
    if (direction) {
      setRewardsFlash(direction)
      setRewardsFlashNonce((n) => n + 1)
    }
    try {
      window.sessionStorage.setItem(REWARDS_FLASH_BASELINE_KEY, String(current))
    } catch {
      /* ignore */
    }
  }, [showRewards, rewardsMetric])

  const messageHeadline = !hasSupply
    ? `Deposit ${depositLabel} to earn ${earn24Label} a day.`
    : !showRewards
      ? `Your first ${earn24Label} lands tomorrow.`
      : `You earn ${earn24Label} by tomorrow.`

  const showingStale = staleFromCache && phantomCache != null
  const tileHeadline = showingStale
    ? `${phantomCache.display.vaultMajorLabel} in your vault.`
    : `${vaultMajorLabel} in your vault.`
  const tileSubLine = showingStale
    ? `${phantomCache.display.subLine} · updated ${formatPhantomUpdatedClock(phantomCache.updatedAt)}`
    : subLine
  const tileShowRewards = showingStale ? phantomCache.display.showRewards : showRewards
  const tileRewardsMajor = showingStale
    ? phantomCache.display.rewardsMajorLabel
    : rewardsMajorLabel
  const tileMessageHeadline = showingStale
    ? phantomCache.display.messageHeadline
    : messageHeadline
  const tileMessageIsMin = showingStale
    ? phantomCache.display.messageSubKind === 'min'
    : !hasSupply

  const numberAnimClass = freshCrossfade && hydrated ? styles.phantomNumFresh : ''

  const persistPhantom = useCallback(
    (ratePatch: PhantomRateCacheDisplay) => {
      if (!uid || !hydrated) return
      writeLastKnownPhantom({
        uid,
        updatedAt: Date.now(),
        position: pickPhantomPosition(position),
        display: {
          vaultMajorLabel,
          subLine,
          rewardsMajorLabel: showRewards ? rewardsMajorLabel : null,
          showRewards,
          messageHeadline,
          messageSubKind: hasSupply ? 'corridor' : 'min',
          ...ratePatch,
        },
      })
      setPhantomCache(readLastKnownPhantom(uid))
    },
    [
      uid,
      hydrated,
      position,
      vaultMajorLabel,
      subLine,
      showRewards,
      rewardsMajorLabel,
      messageHeadline,
      hasSupply,
    ]
  )

  useEffect(() => {
    if (!uid || !hydrated || wroteHydratedRef.current) return
    wroteHydratedRef.current = true
    persistPhantom({
      dailyReturnPct: rateModel.dailyReturnPct,
      usdcSharePct: rateModel.usdcSharePct,
      bankSharePct: rateModel.bankSharePct,
      riskLevelLabel: phantomCache?.display.riskLevelLabel ?? 'Moderate',
      onTimeLabel: phantomCache?.display.onTimeLabel ?? 'On time — of 30 days',
      delayed: rateModel.delayed,
    })
  }, [
    uid,
    hydrated,
    persistPhantom,
    rateModel.dailyReturnPct,
    rateModel.usdcSharePct,
    rateModel.bankSharePct,
    rateModel.delayed,
    phantomCache?.display.riskLevelLabel,
    phantomCache?.display.onTimeLabel,
  ])

  if (manageOpen) {
    return <ManageAgent onBack={() => setManageOpen(false)} />
  }

  const typingPaused = !online || waitExpired || prefersReducedMotion()

  return (
    <section className={styles.root} aria-label="Earn vault">
      {!online ? (
        <div className={styles.offlinePill} role="status">
          <span className={styles.offlineDot} aria-hidden />
          <span>Offline</span>
        </div>
      ) : null}
      <div className={styles.message}>
        <div className={styles.speakerPill}>
          <SpeakerAvatar agent="sam" size={32} shape="circle" priority />
          <span className={styles.speakerName}>Vault Manager</span>
        </div>

        <div className={styles.tileWrap}>
          <div className={styles.tile} ref={tileRef}>
            <SkylineVaultVideo intersectRoot={tileRef} />
            <div className={styles.tint} aria-hidden />
            <div className={styles.tileContent}>
              <div className={styles.copyBlock}>
                {showTilePlaceholders ? (
                  <>
                    <span
                      className={[
                        styles.tileSkel,
                        styles.tileSkelHead,
                        skelPulse ? '' : styles.tileSkelPaused,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-hidden
                    />
                    <span
                      className={[
                        styles.tileSkel,
                        styles.tileSkelSub,
                        skelPulse ? '' : styles.tileSkelPaused,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      aria-hidden
                    />
                  </>
                ) : (
                  <>
                    <h1 className={[styles.headline, numberAnimClass].filter(Boolean).join(' ')}>
                      {tileHeadline}
                    </h1>
                    <p className={[styles.subLine, numberAnimClass].filter(Boolean).join(' ')}>
                      {tileSubLine}
                    </p>
                  </>
                )}
              </div>
              <div className={styles.videoGap} aria-hidden />
              <div className={styles.rewardsSlot}>
                {showTilePlaceholders ? (
                  <span
                    className={[
                      styles.tileSkel,
                      styles.tileSkelRewards,
                      skelPulse ? '' : styles.tileSkelPaused,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-hidden
                  />
                ) : tileShowRewards && tileRewardsMajor ? (
                  <>
                    <div
                      key={`rewards-flash-${rewardsFlashNonce}-${rewardsFlash || 'idle'}`}
                      className={[
                        styles.rewardsValue,
                        numberAnimClass,
                        rewardsFlash === 'up' ? styles.rewardsFlashUp : '',
                        rewardsFlash === 'down' ? styles.rewardsFlashDown : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onAnimationEnd={() => setRewardsFlash(null)}
                    >
                      {tileRewardsMajor}
                    </div>
                    <div className={styles.rewardsLabel}>earned so far</div>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className={styles.lilacSlot}>
          {!messageReady ? (
            <div className={styles.lilacTyping} aria-hidden>
              <DeskTypingDots tone="onLavender" paused={typingPaused} />
            </div>
          ) : (
            <div
              className={[
                styles.gotItCard,
                messagePop && !hasCache ? styles.gotItCardPop : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <p className={[styles.gotItText, numberAnimClass].filter(Boolean).join(' ')}>
                {tileMessageHeadline}
              </p>
              {tileMessageIsMin ? (
                <p className={styles.gotItSub}>
                  Minimum {formatSpacedInt(RATE_PANEL_MIN_USDC)} USDC, paid back in USDC.
                </p>
              ) : (
                <p className={styles.gotItSub}>
                  Your <CountryFlag src={ICON_USDC} label="USDC" size={16} /> settles payments
                  from <CountryFlag src={FLAG_MZ} label="Mozambique" size={16} /> to{' '}
                  <CountryFlag src={FLAG_ZA} label="South Africa" size={16} />.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <EarnVaultRatePanel
        numbersReady={numbersReady}
        stale={staleFromCache}
        cached={phantomCache?.display}
        onFresh={persistPhantom}
        skelPulse={showTilePlaceholders && skelPulse}
      />
    </section>
  )
}
