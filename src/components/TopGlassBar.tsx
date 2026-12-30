'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useAuthStore } from '@/store/auth'
import { useUserProfileStore } from '@/store/userProfile'
import { useHomeMenuSheet } from '@/store/useHomeMenuSheet'
import { useRoutingAiStore } from '@/store/routingAi'
import { useEarnAgentStore } from '@/store/earnAgent'
import { isAgentConnected } from '@/lib/agent/agentConnection'
import { USER_PLACEHOLDER_AVATAR } from '@/lib/avatarAssets'
import { prefetchAuthImages } from '@/lib/prefetchAuthImages'
import HomeOfflinePill from '@/components/HomeOfflinePill'

type TopGlassBarProps = {
  hideLogo?: boolean // Hide logo for third-party profiles
  glassShardSrc?: string // Custom glass shard image path
  hideIcons?: boolean // Kept for third-party profiles that used to overlay their own icons
}

export default function TopGlassBar({
  hideLogo = false,
  glassShardSrc,
}: TopGlassBarProps = {}) {
  const pathname = usePathname()
  const isActivityPage = pathname === '/activity'
  const isHome = pathname === '/' || pathname === '/landing2'
  const isAuthed = useAuthStore((s) => s.isAuthed)
  const authReady = useAuthStore((s) => s.authReady)
  const openAuthEntrySignup = useAuthStore((s) => s.openAuthEntrySignup)
  const avatarUrl = useUserProfileStore((s) => s.profile.avatarUrl)
  const openMenu = useHomeMenuSheet((s) => s.open)
  const deskAiState = useRoutingAiStore((s) => s.aiState)
  const earnAgent = useEarnAgentStore((s) => s.agent)
  /** While Cursor is connected the avatar is Cursor's icon (same ring, no dot). */
  const cursorConnected = isAgentConnected({ deskAiState, earnAgent })

  const defaultGlassShard = '/assets/core/glass-top-4.png'
  const glassShard = glassShardSrc || defaultGlassShard
  const face = avatarUrl || USER_PLACEHOLDER_AVATAR
  const [avatarLeaving, setAvatarLeaving] = useState(false)
  const wasAuthedRef = useRef(isAuthed)
  useEffect(() => {
    if (wasAuthedRef.current && !isAuthed) {
      setAvatarLeaving(true)
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const t = window.setTimeout(() => setAvatarLeaving(false), reduce ? 0 : 280)
      wasAuthedRef.current = isAuthed
      return () => window.clearTimeout(t)
    }
    wasAuthedRef.current = isAuthed
    if (isAuthed) setAvatarLeaving(false)
  }, [isAuthed])
  const showHomeAvatar = !hideLogo && isHome && (isAuthed || avatarLeaving)
  /** Unauth home: G is a hit target for sign-up (still showcase). */
  const gOpensSignup = isHome && authReady && !isAuthed

  return (
    <div className="page-title-gobankless">
      <Image
        src={glassShard}
        alt=""
        className="glass-shard-small"
        width={729}
        height={713}
        priority
        sizes="729px"
        quality={92}
      />
      <Image
        src="/assets/core/spraypaint-2.png"
        alt=""
        className="spraypaint-effect"
        width={300}
        height={120}
        priority
        sizes="300px"
        quality={92}
      />
      {!hideLogo &&
        (isActivityPage ? (
          <Image
            src="/assets/Activity.png"
            alt="Activity"
            className="gobankless-logo activity-logo"
            width={220}
            height={65}
            priority
            sizes="220px"
            quality={92}
            style={{ transform: 'scale(0.7)', transformOrigin: 'left center' }}
          />
        ) : gOpensSignup ? (
          <button
            type="button"
            className="gobankless-logo gobankless-logo--signup"
            id="home-g-logo"
            aria-label="Sign up"
            onClick={() => openAuthEntrySignup()}
            onMouseEnter={() => prefetchAuthImages()}
            onTouchStart={() => prefetchAuthImages()}
          >
            <Image
              src="/assets/core/Distressed_Charcoal_G_Logo.png"
              alt=""
              width={72}
              height={72}
              priority
              sizes="72px"
              quality={92}
              style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
            />
          </button>
        ) : (
          <div className="gobankless-logo" id="home-g-logo" aria-hidden={false}>
            <Image
              src="/assets/core/Distressed_Charcoal_G_Logo.png"
              alt="PAGA"
              width={72}
              height={72}
              priority
              sizes="72px"
              quality={92}
              style={{ width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }}
            />
          </div>
        ))}
      {showHomeAvatar ? (
        <button
          type="button"
          className="home-menu-avatar"
          aria-label="Open menu"
          onClick={() => openMenu()}
        >
          {cursorConnected ? (
            // eslint-disable-next-line @next/next/no-img-element -- circular crop; matches board
            <img src="/assets/agents/cursor.png" alt="" className="home-menu-avatar-img home-menu-avatar-img--cursor" />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- circular crop; matches board
            <img src={face} alt="" className="home-menu-avatar-img" />
          )}
        </button>
      ) : null}
      {!hideLogo && isHome ? <HomeOfflinePill /> : null}
    </div>
  )
}
