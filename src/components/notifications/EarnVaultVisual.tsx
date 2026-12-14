'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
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
import { ManageAgent } from './ManageAgent'
import { EarnVaultRatePanel } from './EarnVaultRatePanel'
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

const SIGNUP_TILE_VIDEO = '/assets/signup-tile-skyline.mp4'
const SIGNUP_TILE_POSTER = '/assets/signup-tile-skyline-poster.jpg'
const SIGNUP_TILE_BASE = '#9A9393'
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

function SkylineVaultVideo() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const mountAtRef = useRef(Date.now())
  const online = useConnectivityStore((s) => s.online)
  const [wantVideo, setWantVideo] = useState(false)
  const [posterReady, setPosterReady] = useState(false)
  const [videoReady, setVideoReady] = useState(false)
  const [instant, setInstant] = useState(false)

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
    img.src = SIGNUP_TILE_POSTER
    if (img.complete && img.naturalWidth > 0) setPosterReady(true)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!wantVideo) {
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
  }, [wantVideo])

  useEffect(() => {
    if (!wantVideo || !videoReady) return
    const el = videoRef.current
    if (!el) return
    el.muted = true
    const attempt = () => {
      if (!el.paused) return
      void el.play().catch(() => {})
    }
    attempt()
    const id = window.setInterval(attempt, 400)
    return () => window.clearInterval(id)
  }, [wantVideo, videoReady])

  const showShimmer = !posterReady && online && !instant
  const posterVisible = posterReady || instant
  const videoVisible = wantVideo && videoReady

  return (
    <>
      <div
        className={styles.videoBase}
        style={{ background: SIGNUP_TILE_BASE }}
        aria-hidden
      />
      {showShimmer ? <div className={styles.videoShimmer} aria-hidden /> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={SIGNUP_TILE_POSTER}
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
      {wantVideo ? (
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
          muted
          loop
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-hidden
        >
          <source src={SIGNUP_TILE_VIDEO} type="video/mp4" />
        </video>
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

export function EarnVaultVisual(_props?: {
  onSupply?: () => Promise<void> | void
  onWithdraw?: () => void
}) {
  const position = useVaultStore((s) => s.position)
  const setPendingSupply = useVaultStore((s) => s.setPendingSupply)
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

  if (manageOpen) {
    return <ManageAgent onBack={() => setManageOpen(false)} />
  }

  const messageHeadline = !hasSupply
    ? `Deposit ${depositLabel} to earn ${earn24Label} a day.`
    : !showRewards
      ? `Your first ${earn24Label} lands tomorrow.`
      : `You earn ${earn24Label} by tomorrow.`

  return (
    <section className={styles.root} aria-label="Earn vault">
      <div className={styles.message}>
        <div className={styles.speakerPill}>
          <SpeakerAvatar agent="sam" size={32} shape="circle" priority />
          <span className={styles.speakerName}>Vault Manager</span>
        </div>

        <div className={styles.tileWrap}>
          <div className={styles.tile}>
            <SkylineVaultVideo />
            <div className={styles.tint} aria-hidden />
            <div className={styles.tileContent}>
              <div className={styles.copyBlock}>
                <h1 className={styles.headline}>{vaultMajorLabel} in your vault.</h1>
                <p className={styles.subLine}>{subLine}</p>
              </div>
              <div className={styles.videoGap} aria-hidden />
              <div className={styles.rewardsSlot}>
                {showRewards ? (
                  <>
                    <div
                      key={`rewards-flash-${rewardsFlashNonce}-${rewardsFlash || 'idle'}`}
                      className={[
                        styles.rewardsValue,
                        rewardsFlash === 'up' ? styles.rewardsFlashUp : '',
                        rewardsFlash === 'down' ? styles.rewardsFlashDown : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onAnimationEnd={() => setRewardsFlash(null)}
                    >
                      {rewardsMajorLabel}
                    </div>
                    <div className={styles.rewardsLabel}>earned so far</div>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className={styles.gotItCard}>
          <p className={styles.gotItText}>{messageHeadline}</p>
          {!hasSupply ? (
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
      </div>

      <EarnVaultRatePanel />
    </section>
  )
}
