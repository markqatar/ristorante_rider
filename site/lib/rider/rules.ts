import { localParts, zonedInstant } from '@/lib/business-time'
import { round2 } from '@/lib/format'

// The riders' rules that need no database: PURE, tested alone (node --test).

export const MINUTE_MS = 60_000
/** Free orders older than this are not offered any more */
export const FREE_WINDOW_MS = 24 * 60 * MINUTE_MS
/** After the delivery the rider still sees the customer's data for this long */
export const AFTER_DELIVERY_MS = 30 * MINUTE_MS
/** An assigned order the rider's phone has not received after this long is shown to the restaurant */
export const UNSEEN_AFTER_MS = 3 * MINUTE_MS
/** Less than this missing (1 riyal) is change that nobody had: the order is paid */
export const SMALL_SHORT = 1

export interface PaymentFacts {
  paymentMethod: string
  paymentStatus: string
  paidAt: Date | null
}

/** Paid: also an order whose status a late "payment started" wrote over, which still has paidAt. */
export const isPaid = (o: PaymentFacts): boolean => o.paymentStatus === 'PAID' || o.paidAt !== null

/** It is known how this order is paid: already, or in cash at the door. An unpaid online order goes to no rider. */
export const isSettled = (o: PaymentFacts): boolean => isPaid(o) || o.paymentMethod === 'CASH'

/** Cash to collect at the door. */
export const cashDue = (o: PaymentFacts & { total: number }): number => (isPaid(o) || o.paymentMethod !== 'CASH' ? 0 : round2(Math.max(0, o.total)))

export type AmountCheck = 'exact' | 'small_short' | 'short' | 'over' | 'invalid'

/** The declared cash against what was due. The tip is never declared: more than due is refused. */
export function checkAmount(due: number, amount: number): AmountCheck {
  if (!Number.isFinite(amount) || amount < 0) return 'invalid'
  const missing = round2(due - amount)
  if (missing < 0) return 'over'
  if (missing === 0) return 'exact'
  return missing < SMALL_SHORT ? 'small_short' : 'short'
}

/** Whether that amount pays the order. */
export const amountPays = (due: number, amount: number): boolean => ['exact', 'small_short'].includes(checkAmount(due, amount))

/**
 * When an action happened: the phone's time, kept between the event before it and now. A phone with a wrong clock, or
 * an action sent an hour later, never writes a delivery before its pick-up or in the future.
 */
export function clampHappenedAt(claimed: Date | null | undefined, after: Date | null, now: Date): Date {
  if (!claimed || Number.isNaN(claimed.getTime()) || claimed > now) return now
  return after && claimed < after ? new Date(Math.min(after.getTime(), now.getTime())) : claimed
}

/** Start of the riders' day: 06:00 in Doha, so an evening shift that ends after midnight stays one day. */
export function riderDayStart(now: Date): Date {
  const SIX = 6 * 60
  const { minutes } = localParts(now.getTime())
  const { ymd } = localParts(minutes < SIX ? now.getTime() - 24 * 60 * MINUTE_MS : now.getTime())
  return new Date(zonedInstant(ymd, SIX))
}

/** Steps of an order, forward only; a closed order never moves (a delivery is reopened with its own action). */
const STEPS: readonly string[] = ['PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'DELIVERED']

export function canMoveTo(from: string, to: string): boolean {
  if (from === 'DELIVERED' || from === 'CANCELLED') return false
  if (to === 'CANCELLED') return true
  return STEPS.indexOf(to) > STEPS.indexOf(from)
}

/** Wrong passwords in a row before the first wait, then how long each wait is (minutes): the last one repeats. */
export const LOGIN_FREE_ATTEMPTS = 5
export const LOGIN_BLOCK_MINUTES = [1, 5, 15] as const

/** Minutes to wait after the `failures`-th wrong password in a row; 0 = none. */
export function loginBlockMinutes(failures: number): number {
  const i = failures - LOGIN_FREE_ATTEMPTS
  return i < 0 ? 0 : LOGIN_BLOCK_MINUTES[Math.min(i, LOGIN_BLOCK_MINUTES.length - 1)]
}

/**
 * The ways a phone number may have been saved, digits only: "+974 5555 1234", "00974 55551234" and "5555 1234" are the
 * same phone. Empty for a text that is not a phone number.
 */
export function phoneVariants(value: string): string[] {
  if (!/^[\d\s()+./-]+$/.test(value.trim())) return []
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('974')) digits = digits.slice(3)
  if (digits.length < 6) return []
  return digits.length === 8 ? [digits, `974${digits}`, `00974${digits}`] : [digits, `00${digits}`]
}
