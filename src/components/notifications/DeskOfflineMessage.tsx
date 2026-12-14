'use client'

import { DESK_TEAM } from '@/lib/desk/threadModel'
import { formatLastUpdatedClock, useConnectivityStore } from '@/store/connectivity'
import { SpeakerAvatar } from '@/components/notifications/SpeakerAvatar'
import styles from './DeskOfflineMessage.module.css'

/**
 * Routing Manager offline post (86.5) — same message shape as the funding tile.
 */
export function DeskOfflineMessage() {
  const lastUpdatedAt = useConnectivityStore((s) => s.lastUpdatedAt)
  const clock =
    typeof lastUpdatedAt === 'number' && lastUpdatedAt > 0
      ? formatLastUpdatedClock(lastUpdatedAt)
      : formatLastUpdatedClock(Date.now())
  const agent = DESK_TEAM.sam

  return (
    <article className={styles.message} data-desk-speaker="sam" data-desk-offline="true" role="status">
      <div className={styles.speakerPill}>
        <SpeakerAvatar agent="sam" size={32} shape="circle" priority />
        <span className={styles.speakerName}>{agent.name}</span>
      </div>
      <div className={styles.tile}>
        <h2 className={styles.headline}>You&apos;re offline.</h2>
        <p className={styles.body}>
          Sending is paused until you&apos;re back. Your payments and proofs are still here, and
          anything already on its way keeps going.
        </p>
        <div className={styles.footer}>
          <span className={styles.footerDot} aria-hidden />
          <span>Last updated {clock}</span>
        </div>
      </div>
    </article>
  )
}
