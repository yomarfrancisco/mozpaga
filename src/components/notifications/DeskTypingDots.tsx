'use client'

import styles from './DeskTypingDots.module.css'

export function DeskTypingDots({
  tone = 'default',
  paused = false,
  label = 'Writing',
}: {
  /** onLavender = deeper purple on #CDC6F8 placeholder tiles */
  tone?: 'default' | 'onLavender'
  paused?: boolean
  label?: string
}) {
  return (
    <div
      className={[
        styles.dots,
        tone === 'onLavender' ? styles.onLavender : '',
        paused ? styles.paused : '',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label={label}
      aria-live="polite"
    >
      <span className={styles.dot} />
      <span className={styles.dot} />
      <span className={styles.dot} />
    </div>
  )
}
