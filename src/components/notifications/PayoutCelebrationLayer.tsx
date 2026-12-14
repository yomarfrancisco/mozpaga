'use client'

import { useEffect, useState } from 'react'
import {
  getPayoutCelebrationState,
  onPayoutCelebrationChange,
  type PayoutCelebrationState,
} from '@/lib/notifications/payoutCelebration'
import styles from './PayoutCelebrationLayer.module.css'

function TickSvg({ size = 52, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        className={className}
        d="M5 12l5 5 9-10"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Full-sheet lilac celebration (board 52.9 / 87.15). Mount inside the desk sheet.
 */
export function PayoutCelebrationLayer() {
  const [snap, setSnap] = useState<PayoutCelebrationState>(() => getPayoutCelebrationState())

  useEffect(() => onPayoutCelebrationChange(() => setSnap(getPayoutCelebrationState())), [])

  if (!snap.active || snap.mode !== 'takeover') return null

  const mask = snap.accountMask ? ` ${snap.accountMask}` : ''
  const amount = String(snap.amountLabel || '').replace(/ /g, '\u00a0')

  return (
    <div className={styles.layer} aria-live="polite" aria-label="Paid out">
      <div
        className={[styles.takeover, snap.reduced ? styles.takeoverReduced : '']
          .filter(Boolean)
          .join(' ')}
      >
        <div className={styles.circle}>
          <span className={styles.tickWrap}>
            <TickSvg className={styles.tickPath} />
          </span>
        </div>
        <div className={styles.copy}>
          <p className={styles.headline}>Paid out</p>
          <div className={styles.pill}>
            <span className={styles.pillAmount}>{amount || 'Paid'}</span>
            <span className={styles.pillChevron} aria-hidden>
              ›
            </span>
            {snap.bankLogoSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className={styles.pillLogo}
                src={snap.bankLogoSrc}
                alt=""
                width={22}
                height={22}
                draggable={false}
              />
            ) : null}
            <span className={styles.pillBank}>
              {snap.bankShort}
              {mask}
            </span>
          </div>
          {snap.elapsedLabel ? (
            <p className={styles.elapsed}>{snap.elapsedLabel}</p>
          ) : null}
        </div>
      </div>
    </div>
  )
}
