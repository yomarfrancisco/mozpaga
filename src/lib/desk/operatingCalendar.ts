/**
 * Public operating-window and holiday calendar.
 * Holidays are the committed ZA/MZ lists. They do not by themselves move a journey.
 */

export type HolidayEntry = { date: string; name: string }

export const COMMITTED_HOLIDAYS: Record<string, { ZA: HolidayEntry[]; MZ: HolidayEntry[] }> = {
  '2026': {
    ZA: [
      { date: '2026-01-01', name: "New Year's Day" },
      { date: '2026-03-21', name: 'Human Rights Day' },
      { date: '2026-04-03', name: 'Good Friday' },
      { date: '2026-04-06', name: 'Family Day' },
      { date: '2026-04-27', name: 'Freedom Day' },
      { date: '2026-05-01', name: "Workers' Day" },
      { date: '2026-06-16', name: 'Youth Day' },
      { date: '2026-08-09', name: "National Women's Day" },
      { date: '2026-08-10', name: "National Women's Day (observed)" },
      { date: '2026-09-24', name: 'Heritage Day' },
      { date: '2026-12-16', name: 'Day of Reconciliation' },
      { date: '2026-12-25', name: 'Christmas Day' },
      { date: '2026-12-26', name: 'Day of Goodwill' },
    ],
    MZ: [
      { date: '2026-01-01', name: "New Year's Day" },
      { date: '2026-02-03', name: "Heroes' Day" },
      { date: '2026-04-07', name: "Women's Day" },
      { date: '2026-05-01', name: "Workers' Day" },
      { date: '2026-06-25', name: 'Independence Day' },
      { date: '2026-09-07', name: 'Victory Day' },
      { date: '2026-09-25', name: 'Armed Forces Day' },
      { date: '2026-10-04', name: 'Peace and Reconciliation Day' },
      { date: '2026-12-25', name: 'Christmas Day' },
    ],
  },
}

const RELEASE_TIMES_SAST = ['09:00', '11:00', '13:00', '15:00', '17:00']
const CYCLE = '09:00–09:00 SAST'
const LANDING_RULE =
  'When a payment lands is on that payment’s journey (get_payments.journeys / slots), not a desk-wide cut-off.'
const CALENDAR_NOTE =
  'These are the published release times and the committed ZA and MZ holiday lists. A payment’s landing times remain on get_payments.journeys. The live payout planner places slots on the release times and does not skip a date solely because it is a weekend or a listed holiday. If a slot is moved, quote the current atLabel.'

export function publishedCalendarYears(): string[] {
  return Object.keys(COMMITTED_HOLIDAYS).sort()
}

export function assembleOperatingCalendar(body: { year?: unknown } = {}): {
  status: number
  json: Record<string, unknown>
} {
  const years = publishedCalendarYears()
  let selected = years
  if (body.year != null && body.year !== '') {
    const year = String(body.year).trim()
    if (!/^\d{4}$/.test(year) || !COMMITTED_HOLIDAYS[year]) {
      return { status: 400, json: { error: 'year is not published' } }
    }
    selected = [year]
  }
  const holidays: Record<string, { ZA: HolidayEntry[]; MZ: HolidayEntry[] }> = {}
  for (const year of selected) holidays[year] = COMMITTED_HOLIDAYS[year]!
  return {
    status: 200,
    json: {
      ok: true,
      timezone: 'Africa/Johannesburg',
      cycle: CYCLE,
      releaseTimesSast: [...RELEASE_TIMES_SAST],
      years: selected,
      holidays,
      landingRule: LANDING_RULE,
      note: CALENDAR_NOTE,
    },
  }
}
