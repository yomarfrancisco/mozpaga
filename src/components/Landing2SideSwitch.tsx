'use client'

import clsx from 'clsx'
import { DeskMark } from '@/components/icons/DeskMark'
import { EarnModeMark } from '@/components/icons/EarnModeMark'
import type { SignupSide } from '@/lib/signup/signupDesignConfig'

/**
 * Same Settle/Supply control as home. Landing2 only scales it into the phone
 * field; the home switch markup and CSS stay unchanged.
 */
export function Landing2SideSwitch({
  side,
  onSideChange,
}: {
  side: SignupSide
  onSideChange: (side: SignupSide) => void
}) {
  const sendFocused = side === 'settle'

  return (
    <div
      className={clsx('home-side-switch', {
        'is-fund': !sendFocused,
      })}
      role="group"
      aria-label="Settle or Supply"
    >
      <span
        className="home-side-switch-thumb"
        style={{
          transform: `translateX(${sendFocused ? 0 : 100}px)`,
        }}
        aria-hidden
      />
      <button
        type="button"
        className="home-side-switch-btn home-side-switch-btn--send"
        aria-pressed={sendFocused}
        aria-label="Settle payments"
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => onSideChange('settle')}
      >
        <DeskMark
          size={50}
          className="fab-desk-glyph desk-mark-fab"
          motion="idle"
          eye={sendFocused ? '#AB9FF2' : '#F4F2FB'}
        />
      </button>
      <button
        type="button"
        className="home-side-switch-btn home-side-switch-btn--fund"
        aria-pressed={!sendFocused}
        aria-label="Supply USDC"
        onPointerDown={(event) => event.preventDefault()}
        onClick={() => onSideChange('supply')}
      >
        <EarnModeMark
          width={40}
          className="fab-desk-glyph"
          active={!sendFocused}
          animate
          float={!sendFocused}
        />
      </button>
    </div>
  )
}
