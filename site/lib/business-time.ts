/**
 * Business wall-clock time — PURE, client-safe, no imports (the screens' test builds load it alone).
 *
 * Offers, coupons and customer discounts are scheduled in the restaurant's time zone (Asia/Qatar),
 * whatever the time zone of the browser or of the process: every function takes the zone
 * explicitly (default BUSINESS_TIME_ZONE) and reads the wall clock through Intl, never through the
 * host's local time. Round 3 design §1.5, draft A§1.2 / A§4.1.
 *
 * Date-only admin fields (promotion / coupon / discount start and end dates) are stored at 00:00
 * UTC of the chosen day (the admin dialogs send `new Date('YYYY-MM-DD').toISOString()`), so the
 * chosen calendar day is `toISOString().slice(0, 10)` of the stored value (ymdOfStoredDate). Both
 * bounds are inclusive calendar days in the business zone.
 *
 * Weekly windows (promotions): `daysOfWeek` (0 = Sunday … 6 = Saturday, empty = every day),
 * `timeFrom` / `timeTo` "HH:MM" (null side = start / end of the day):
 *   - from < to: [from, to) on day D;
 *   - from > to: an overnight window, [from, 24:00) on D plus [00:00, to) on D+1, and the window
 *     belongs to the day it STARTS (D must satisfy the days and the date range);
 *   - from == to (both set): all day (new saves refuse it);
 *   - a non-null time that is not a valid HH:MM in 00:00..23:59 makes the window never active
 *     (fail closed: an unreadable stored time must never widen an offer).
 */

export const BUSINESS_TIME_ZONE = 'Asia/Qatar'

const MINUTE_MS = 60_000
const DAY_MINUTES = 1440

export interface LocalParts {
  /** Local calendar day, YYYY-MM-DD */
  ymd: string
  /** 0 = Sunday … 6 = Saturday */
  weekday: number
  /** Minutes since local midnight, 0..1439 */
  minutes: number
}

// One formatter per zone: nextWindowChange evaluates dozens of instants per rule
const formatters = new Map<string, Intl.DateTimeFormat>()
function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
    formatters.set(tz, f)
  }
  return f
}

/** Wall clock of the instant `at` (epoch ms) in `tz`. */
export function localParts(at: number, tz: string = BUSINESS_TIME_ZONE): LocalParts {
  const parts = formatterFor(tz).formatToParts(new Date(at))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0'
  const ymd = `${get('year')}-${get('month')}-${get('day')}`
  // Some engines still print "24" for midnight even with h23
  const hour = Number(get('hour')) % 24
  return { ymd, weekday: weekdayOfYmd(ymd), minutes: hour * 60 + Number(get('minute')) }
}

function ymdToUtcMs(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function utcMsToYmd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

/** Offset of `tz` at instant `at`, in ms (wall clock read as UTC minus the instant, to the minute). */
function offsetAt(at: number, tz: string): number {
  const atMinute = Math.floor(at / MINUTE_MS) * MINUTE_MS
  const p = localParts(atMinute, tz)
  return ymdToUtcMs(p.ymd) + p.minutes * MINUTE_MS - atMinute
}

/**
 * Epoch ms of the local wall time `ymd` + `minutes` (may be 1440 = the next midnight) in `tz`.
 * Two passes on the zone offset, so it is also right around a DST change.
 */
export function zonedInstant(ymd: string, minutes: number, tz: string = BUSINESS_TIME_ZONE): number {
  const wall = ymdToUtcMs(ymd) + minutes * MINUTE_MS
  const first = wall - offsetAt(wall, tz)
  const second = wall - offsetAt(first, tz)
  return second
}

/** Calendar arithmetic on YYYY-MM-DD (zone-free). */
export function addDaysYmd(ymd: string, days: number): string {
  return utcMsToYmd(ymdToUtcMs(ymd) + days * DAY_MINUTES * MINUTE_MS)
}

/** 0 = Sunday … 6 = Saturday of a calendar day (zone-free). */
export function weekdayOfYmd(ymd: string): number {
  return new Date(ymdToUtcMs(ymd)).getUTCDay()
}

/** The calendar day an admin chose for a date-only field (stored at 00:00 UTC of that day); null = open bound. */
export function ymdOfStoredDate(d: Date | string | null | undefined): string | null {
  if (d == null) return null
  const date = d instanceof Date ? d : new Date(d)
  const ms = date.getTime()
  if (!Number.isFinite(ms)) return null
  return date.toISOString().slice(0, 10)
}

/**
 * Whether the local day of `at` is within [day of start, day of end], both inclusive; a null
 * bound is open. Coupons and customer discounts (a coupon "valid until 17" works all the 17th).
 */
export function isWithinDateRange(
  at: number,
  start: Date | string | null | undefined,
  end: Date | string | null | undefined,
  tz: string = BUSINESS_TIME_ZONE
): boolean {
  const day = localParts(at, tz).ymd
  const s = ymdOfStoredDate(start)
  const e = ymdOfStoredDate(end)
  return (s === null || day >= s) && (e === null || day <= e)
}

/** "HH:MM" (00:00..23:59, two digits each) → minutes since midnight; null for null and anything else. */
export function parseHm(v: string | null | undefined): number | null {
  if (v == null) return null
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

export interface WeeklyWindow {
  daysOfWeek: readonly number[]
  timeFrom: string | null
  timeTo: string | null
  startDate: Date | string | null
  endDate: Date | string | null
}

/** A window whose stored times are unreadable is never active (fail closed). */
export function hasValidTimes(w: Pick<WeeklyWindow, 'timeFrom' | 'timeTo'>): boolean {
  return (w.timeFrom == null || parseHm(w.timeFrom) !== null) && (w.timeTo == null || parseHm(w.timeTo) !== null)
}

function dayQualifies(w: WeeklyWindow, ymd: string): boolean {
  if (w.daysOfWeek.length > 0 && !w.daysOfWeek.includes(weekdayOfYmd(ymd))) return false
  const s = ymdOfStoredDate(w.startDate)
  const e = ymdOfStoredDate(w.endDate)
  return (s === null || ymd >= s) && (e === null || ymd <= e)
}

/** Whether the weekly window is active at `at` (rules in the module comment). */
export function isWindowActive(w: WeeklyWindow, at: number, tz: string = BUSINESS_TIME_ZONE): boolean {
  if (!hasValidTimes(w)) return false
  const from = w.timeFrom == null ? 0 : (parseHm(w.timeFrom) as number)
  const to = w.timeTo == null ? DAY_MINUTES : (parseHm(w.timeTo) as number)
  const { ymd, minutes } = localParts(at, tz)
  if (from === to) return dayQualifies(w, ymd)
  if (from < to) return minutes >= from && minutes < to && dayQualifies(w, ymd)
  // Overnight: the evening part belongs to today, the early-morning part to yesterday's window
  if (minutes >= from && dayQualifies(w, ymd)) return true
  return minutes < to && dayQualifies(w, addDaysYmd(ymd, -1))
}

/**
 * The first instant > `at` at which isWindowActive flips, searched over the local midnights and the
 * `from` / `to` boundaries of the days at−1 … at+8; null when it does not flip in that horizon
 * (always active, or never active again within 8 days). The state is constant between two
 * consecutive candidates, so the first candidate with another state is the change.
 */
export function nextWindowChange(w: WeeklyWindow, at: number, tz: string = BUSINESS_TIME_ZONE): number | null {
  if (!hasValidTimes(w)) return null
  const from = w.timeFrom == null ? 0 : (parseHm(w.timeFrom) as number)
  const to = w.timeTo == null ? DAY_MINUTES : (parseHm(w.timeTo) as number)
  const today = localParts(at, tz).ymd
  const candidates = new Set<number>()
  for (let d = -1; d <= 8; d++) {
    const ymd = addDaysYmd(today, d)
    for (const m of [0, from, to]) {
      const t = zonedInstant(ymd, m, tz)
      if (t > at) candidates.add(t)
    }
  }
  const state = isWindowActive(w, at, tz)
  for (const t of [...candidates].sort((a, b) => a - b)) {
    if (isWindowActive(w, t, tz) !== state) return t
  }
  return null
}
