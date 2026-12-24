'use client'

import { useEffect, useMemo, useState } from 'react'
import { profileCopy } from '@/lib/menu/profileCopy'
import type { AppLanguage } from '@/store/useAppLanguage'
import {
  dayHasActivity,
  defaultSelectedDay,
  formatDayTitle,
  formatEarningsDayLine,
  formatEarningsTotal,
  formatInvestedNote,
  formatPaymentDayLine,
  formatPaymentTotal,
  formatSentNote,
  mondayFirstWeekday,
  monthHasActivity,
  monthName,
  paidItemsForDay,
  type DayMoney,
} from '@/lib/activity/activityMonth'
import { useActivityMonth } from '@/lib/activity/useActivityMonth'
import { downloadDayPayoutProofPdf } from '@/lib/notifications/payoutProofPdf'
import { sastParts } from '@/lib/routing/routingTime'
import styles from './ActivityPage.module.css'

type Props = {
  wide: boolean
  active: boolean
  language: AppLanguage
  reducedMotion: boolean
  onBack: () => void
  backIcon: React.ReactNode
}

function isFutureDay(
  year: number,
  month: number,
  day: number,
  today: { year: number; month: number; day: number }
) {
  if (year !== today.year) return year > today.year
  if (month !== today.month) return month > today.month
  return day > today.day
}

function shiftMonth(year: number, month: number, delta: number) {
  const next = month + delta
  if (next < 1) return { year: year - 1, month: 12 }
  if (next > 12) return { year: year + 1, month: 1 }
  return { year, month: next }
}

function BackChevron() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M15 5l-7 7 7 7" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function MonthChevron({ later }: { later?: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d={later ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'}
        stroke="#18181B"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 4v11M7 10l5 5 5-5M5 20h14"
        stroke="#18181B"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function ChartTile({
  kind,
  label,
  total,
  note,
  days,
  selectedDay,
  both,
  wide,
  reducedMotion,
  play,
  year,
  month,
  language,
  currency,
  onSelect,
}: {
  kind: 'pay' | 'earn'
  label: string
  total: string
  note: string
  days: DayMoney[]
  selectedDay: number | null
  both: boolean
  wide: boolean
  reducedMotion: boolean
  play: boolean
  year: number
  month: number
  language: 'en' | 'pt'
  currency: 'ZAR' | 'MZN'
  onSelect: (day: number) => void
}) {
  const [hoverDay, setHoverDay] = useState<number | null>(null)
  const max = Math.max(0, ...days.map((d) => d.amount))
  const hover = wide && hoverDay != null ? days[hoverDay - 1] : null

  return (
    <div
      className={`${styles.tile}${kind === 'earn' ? ` ${styles.tileEarn}` : ''}${
        play && !reducedMotion ? ` ${styles.rise}` : ''
      }`}
    >
      <div className={styles.tileTop}>
        <div style={{ marginRight: 'auto' }}>
          <span className={styles.tileLabel}>
            {hover ? formatDayTitle(year, month, hover.day, language) : label}
          </span>
          <span className={styles.tileValue}>
            {hover
              ? kind === 'earn'
                ? formatEarningsTotal(hover.amount, currency)
                : formatPaymentTotal(hover.amount, currency)
              : total}
          </span>
        </div>
        {wide && !hover ? <span className={styles.tileNote}>{note}</span> : null}
      </div>
      {max > 0 ? (
        <div>
          <div className={`${styles.chart}${both ? ` ${styles.chartBoth}` : ''}`}>
            <div className={styles.bars}>
              {days.map((day, index) => {
                const height = max > 0 ? Math.max(day.amount > 0 ? 4 : 0, (day.amount / max) * 100) : 0
                const on = selectedDay === day.day || hoverDay === day.day
                return (
                  <button
                    key={day.day}
                    type="button"
                    className={`${styles.bar}${kind === 'earn' ? ` ${styles.barEarn}` : ''}${
                      on ? ` ${styles.barOn}` : ''
                    }${play && !reducedMotion ? ` ${styles.grow}` : ''}`}
                    style={{
                      height: `${height}%`,
                      animationDelay: play && !reducedMotion ? `${120 + index * 12}ms` : undefined,
                    }}
                    aria-label={`${day.day}`}
                    onClick={() => onSelect(day.day)}
                    onMouseEnter={wide ? () => setHoverDay(day.day) : undefined}
                    onMouseLeave={wide ? () => setHoverDay(null) : undefined}
                  />
                )
              })}
            </div>
          </div>
          <div className={styles.dayLabels}>
            {[1, 8, 15, 22, 29]
              .filter((day) => day <= days.length)
              .map((day) => (
                <span key={day} style={{ left: `${((day - 0.5) / days.length) * 100}%` }}>
                  {day}
                </span>
              ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}

export default function ActivityPage({
  wide,
  active,
  language,
  reducedMotion,
  onBack,
  backIcon,
}: Props) {
  const copy = profileCopy(language)
  const today = sastParts(Date.now())
  const [year, setYear] = useState(today.year)
  const [month, setMonth] = useState(today.month)
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const [downloading, setDownloading] = useState(false)
  const data = useActivityMonth(year, month)
  const lang = language === 'pt' ? 'pt' : 'en'

  useEffect(() => {
    if (!active) return
    const now = sastParts(Date.now())
    setYear(now.year)
    setMonth(now.month)
  }, [active])

  const selected = useMemo(() => {
    if (selectedDay != null) return selectedDay
    return defaultSelectedDay({
      bucket: data.bucket,
      role: data.role,
      todayYear: data.today.year,
      todayMonth: data.today.month,
      todayDay: data.today.day,
    })
  }, [selectedDay, data])

  useEffect(() => {
    setSelectedDay(null)
  }, [year, month])

  const laterDisabled = year > data.today.year || (year === data.today.year && month >= data.today.month)
  const both = data.role === 'both'
  const showPay = data.role !== 'earner'
  const showEarn = data.role !== 'payer'
  const hasActivity = monthHasActivity(data.bucket, data.role)
  const play = active && !reducedMotion

  const payDay = selected != null ? data.bucket.payments[selected - 1] : null
  const earnDay = selected != null ? data.bucket.earnings[selected - 1] : null

  const monthPicker = (
    <div className={wide ? styles.wideMonth : styles.monthRow}>
      <p className={styles.monthName}>{monthName(month, lang)}</p>
      <button
        type="button"
        className={styles.monthBtn}
        aria-label={copy.earlierMonth}
        onClick={() => {
          const next = shiftMonth(year, month, -1)
          setYear(next.year)
          setMonth(next.month)
        }}
      >
        <MonthChevron />
      </button>
      <button
        type="button"
        className={styles.monthBtn}
        aria-label={copy.laterMonth}
        disabled={laterDisabled}
        onClick={() => {
          if (laterDisabled) return
          const next = shiftMonth(year, month, 1)
          setYear(next.year)
          setMonth(next.month)
        }}
      >
        <MonthChevron later />
      </button>
    </div>
  )

  const tiles = (
    <>
      {showPay ? (
        <ChartTile
          kind="pay"
          label={copy.payments}
          total={formatPaymentTotal(data.bucket.paymentTotal, data.paymentCurrency)}
          note={formatSentNote(data.bucket.sentMzn)}
          days={data.bucket.payments}
          selectedDay={selected}
          both={both}
          wide={wide}
          reducedMotion={reducedMotion}
          play={play}
          year={year}
          month={month}
          language={lang}
          currency={data.paymentCurrency}
          onSelect={(day) => {
            if (!isFutureDay(year, month, day, data.today)) setSelectedDay(day)
          }}
        />
      ) : null}
      {showEarn ? (
        <ChartTile
          kind="earn"
          label={copy.earnings}
          total={formatEarningsTotal(data.bucket.earningsTotal, data.earnCurrency)}
          note={formatInvestedNote(data.bucket.investedLocal, data.earnCurrency)}
          days={data.bucket.earnings}
          selectedDay={selected}
          both={both}
          wide={wide}
          reducedMotion={reducedMotion}
          play={play}
          year={year}
          month={month}
          language={lang}
          currency={data.earnCurrency}
          onSelect={(day) => {
            if (!isFutureDay(year, month, day, data.today)) setSelectedDay(day)
          }}
        />
      ) : null}
    </>
  )

  const lead = mondayFirstWeekday(year, month, 1)
  const calendar = (
    <div className={`${styles.calendar}${play ? ` ${styles.rise} ${styles.rise3}` : ''}`}>
      <div className={styles.calGrid}>
        {copy.weekdays.map((day, index) => (
          <span key={`${day}-${index}`} className={styles.weekday}>
            {day}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`pad-${i}`} className={styles.dayPad} />
        ))}
        {Array.from({ length: data.bucket.daysInMonth }, (_, i) => {
          const day = i + 1
          const future =
            year > data.today.year ||
            (year === data.today.year && month > data.today.month) ||
            (year === data.today.year && month === data.today.month && day > data.today.day)
          const activeDay = dayHasActivity(data.bucket, day, data.role)
          const isSelected = selected === day
          return (
            <button
              key={day}
              type="button"
              className={`${styles.dayCell}${activeDay ? ` ${styles.dayActive}` : ''}${
                isSelected ? ` ${styles.daySelected}` : ''
              }${future ? ` ${styles.dayFuture}` : ''}${
                activeDay && play ? ` ${styles.pop}` : ''
              }`}
              style={activeDay && play ? { animationDelay: `${280 + day * 8}ms` } : undefined}
              disabled={future}
              onClick={() => {
                if (!future) setSelectedDay(day)
              }}
            >
              {day}
            </button>
          )
        })}
      </div>
    </div>
  )

  const dayTile =
    hasActivity && selected != null ? (
      <div className={`${styles.dayTile}${play ? ` ${styles.rise} ${styles.rise4}` : ''}`}>
        <p className={styles.dayTitle}>{formatDayTitle(year, month, selected, lang)}</p>
        {showPay && payDay && payDay.amount > 0 ? (
          <div className={styles.proofRow}>
            <div style={{ marginRight: 'auto' }}>
              <span className={styles.proofName}>{copy.proofPayment}</span>
              <span className={styles.proofAmount}>
                {formatPaymentDayLine(payDay.amount, payDay.parts, data.paymentCurrency)}
              </span>
            </div>
            <button
              type="button"
              className={styles.download}
              aria-label={copy.download}
              disabled={downloading}
              onClick={() => {
                const items = paidItemsForDay(data.items, year, month, selected)
                if (!items.length) return
                setDownloading(true)
                void downloadDayPayoutProofPdf(items, data.items).finally(() => setDownloading(false))
              }}
            >
              <DownloadIcon />
            </button>
          </div>
        ) : null}
        {showEarn && earnDay && earnDay.amount > 0 ? (
          <div className={styles.proofRow}>
            <div style={{ marginRight: 'auto' }}>
              <span className={styles.proofName}>{copy.proofEarnings}</span>
              <span className={styles.proofAmount}>
                {formatEarningsDayLine(earnDay.amount, data.earnCurrency)}
              </span>
            </div>
          </div>
        ) : null}
      </div>
    ) : null

  if (wide) {
    return (
      <div className={`${styles.page} ${styles.wide}${both ? ` ${styles.wideBoth}` : ''}`}>
        {monthPicker}
        <div className={styles.wideLeft}>{tiles}</div>
        <div className={styles.wideRight}>
          {calendar}
          {dayTile}
        </div>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.phoneHead}>
        <button type="button" className={styles.back} aria-label="Back" onClick={onBack}>
          {backIcon || <BackChevron />}
        </button>
        <h2 className={styles.title}>{copy.activity}</h2>
      </div>
      <div className={styles.scroll}>
        {monthPicker}
        {tiles}
        {calendar}
        {dayTile}
      </div>
    </div>
  )
}
