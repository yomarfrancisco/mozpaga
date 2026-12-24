'use client'

import Image from 'next/image'
import type { RouteCountry } from '@/lib/menu/currentRoute'
import styles from './RouteStack.module.css'

const PEEK = 46 // how much of each strip shows above the one in front
const STRIP_H = 74
const FRONT_H = 176

type Props = {
  /** "From" or "To". */
  label: string
  countries: RouteCountry[]
  selected: string
  onSelect: (code: string) => void
  /** Strip currently showing "Coming soon". */
  soonCode: string | null
  onSoon: (code: string) => void
  /** False while the page is off screen (keeps strips out of tab order). */
  active: boolean
  soonText: string
  /** Desktop wide pop-up: taller cards that fill the column. */
  wide?: boolean
  /** Extra empty peeks so From and To front cards stay the same height. */
  widePad?: number
}

/**
 * One stack of the Route page (board 103.3): the chosen country as a white card in front, the
 * others as flat strips behind it, nearest first (list order). Tapping a live strip brings it
 * forward; an upcoming one only says "Coming soon".
 */
export default function RouteStack({ label, countries, selected, onSelect, soonCode, onSoon, active, soonText, wide = false, widePad = 0 }: Props) {
  const front = countries.find((c) => c.code === selected) ?? countries[0]
  const others = countries.filter((c) => c.code !== front.code)
  const n = others.length

  if (wide) {
    const stacked = [...others].reverse()
    return (
      <div className={`${styles.stack} ${styles.stackWide}`}>
        {widePad > 0 ? (
          <span
            className={styles.stackWidePad}
            style={{ ['--wide-pad' as string]: String(widePad) }}
            aria-hidden
          />
        ) : null}
        {stacked.map((c) => {
          const showSoon = soonCode === c.code
          const short = c.short ?? c.name
          return (
            <button
              key={c.code}
              type="button"
              className={`${styles.item} ${styles.strip} ${styles.stripWide} ${styles.lifted}`}
              aria-disabled={!c.live ? true : undefined}
              aria-label={c.live ? `${label}: ${c.name}` : `${c.name}, ${soonText}`}
              tabIndex={active ? 0 : -1}
              onClick={() => {
                if (c.live) onSelect(c.code)
                else onSoon(c.code)
              }}
            >
              <span className={`${styles.stripBody} ${styles.stripBodyWide}`}>
                <Image src={c.flag} alt="" width={30} height={30} className={styles.stripFlagWide} unoptimized />
                <span className={styles.stripNameWide}>{showSoon ? soonText : short}</span>
              </span>
            </button>
          )
        })}
        <button
          type="button"
          className={`${styles.item} ${styles.front} ${styles.frontWide} ${styles.lifted}`}
          aria-label={`${label}: ${front.name}`}
          tabIndex={-1}
        >
          <span className={`${styles.frontBody} ${styles.frontBodyWide}`}>
            <Image src={front.flag} alt="" width={120} height={120} className={styles.frontFlagWide} unoptimized />
            <span>
              <span className={styles.frontLabelWide}>{label}</span>
              <span className={styles.frontNameWide}>{front.name}</span>
            </span>
          </span>
        </button>
      </div>
    )
  }

  return (
    <div className={styles.stack} style={{ height: FRONT_H + n * PEEK }}>
      {countries.map((c) => {
        const isFront = c.code === front.code
        const depth = isFront ? 0 : others.indexOf(c) + 1 // 1 = nearest
        const fromBack = n - depth
        const style = isFront
          ? { top: n * PEEK, height: FRONT_H, zIndex: n + 2 }
          : { top: fromBack * PEEK, height: STRIP_H, zIndex: fromBack + 1 }
        const strong = isFront || fromBack > 0
        const showSoon = soonCode === c.code
        const short = c.short ?? c.name
        return (
          <button
            key={c.code}
            type="button"
            className={`${styles.item} ${isFront ? styles.front : styles.strip} ${strong ? styles.lifted : ''}`}
            style={style}
            aria-disabled={!isFront && !c.live ? true : undefined}
            aria-label={isFront ? `${label}: ${c.name}` : c.live ? `${label}: ${c.name}` : `${c.name}, ${soonText}`}
            tabIndex={active && !isFront ? 0 : -1}
            onClick={() => {
              if (isFront) return
              if (c.live) onSelect(c.code)
              else onSoon(c.code)
            }}
          >
            <span className={styles.stripBody} style={{ opacity: isFront ? 0 : 1 }} aria-hidden>
              <Image src={c.flag} alt="" width={24} height={24} className={styles.stripFlag} unoptimized />
              <span className={styles.stripName}>{showSoon ? soonText : short}</span>
            </span>
            <span className={styles.frontBody} style={{ opacity: isFront ? 1 : 0 }} aria-hidden>
              <Image src={c.flag} alt="" width={56} height={56} className={styles.frontFlag} unoptimized />
              <span>
                <span className={styles.frontLabel}>{label}</span>
                <span className={styles.frontName}>{c.name}</span>
              </span>
            </span>
          </button>
        )
      })}
    </div>
  )
}
