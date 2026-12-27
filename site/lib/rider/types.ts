// The riders' words: codes stored in the database and sent to the app. PURE, client-safe, no imports: the riders' app
// keeps a copy of this file (ristorante_rider/src/api/types.ts). Installed apps know only the codes they were built with:
// never change the meaning of one, only add.

/** Statuses an order can be delivered from. A rider never sees PENDING and never writes PENDING, CONFIRMED or CANCELLED. */
export const RIDER_OPEN_STATUSES = ['CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'] as const
export type RiderOpenStatus = (typeof RIDER_OPEN_STATUSES)[number]
export type OrderStatusCode = 'PENDING' | RiderOpenStatus | 'DELIVERED' | 'CANCELLED'

/** What a rider can report at the door. The order stays theirs: the restaurant decides. */
export const DELIVERY_PROBLEMS = ['no_answer', 'wrong_address', 'refused', 'other'] as const
export type DeliveryProblem = (typeof DELIVERY_PROBLEMS)[number]

/** Why the cash taken is less than what was due. */
export const SHORT_REASONS = ['partial', 'refused_item', 'other'] as const
export type ShortReason = (typeof SHORT_REASONS)[number]

/** Why a collection waits for the restaurant: the order was no longer the rider's to close when the money arrived. */
export const CHECK_REASONS = ['already_closed', 'cancelled', 'passed', 'paid', 'amount_differs'] as const
export type CheckReason = (typeof CHECK_REASONS)[number]

export const RIDER_ACTIONS = ['take', 'release', 'pickup', 'deliver', 'problem'] as const
export type RiderAction = (typeof RIDER_ACTIONS)[number]

/** Rows of order_rider_events. */
export type RiderEventType =
  | 'TAKEN' // by the rider
  | 'RELEASED' // by the rider
  | 'ASSIGNED' // by the restaurant
  | 'REMOVED' // by the restaurant; reason: passed | branch_changed | platform | null
  | 'PICKED_UP'
  | 'DELIVERED' // reason: rider | paid_at_restaurant | not_collected (restaurant), or the short reason (rider)
  | 'PROBLEM'
  | 'PROBLEM_CLEARED' // note: the restaurant's answer, shown to the rider
  | 'REOPENED'
  | 'CASH_TO_CHECK' // reason: a CheckReason
  | 'CASH_CHECKED' // reason: accepted | voided
  | 'PAYMENT_CHANGED' // reason: a PaymentChange
  | 'DETAILS_CHANGED' // reason: source | null
  | 'PAID_TWICE'
  | 'PAID_TWICE_CHECKED'

/** Refusals of a rider's request (`error` of the answer). */
export type RiderErrorCode =
  | 'invalid_body'
  | 'session_ended'
  | 'not_found'
  | 'not_available' // no longer free to take: closed, not confirmed, not paid
  | 'taken' // another rider has it
  | 'not_yours' // it was taken away or passed on
  | 'already_picked_up'
  | 'not_picked_up'
  | 'order_changed' // given again since the app read it
  | 'order_cancelled'
  | 'order_closed'
  | 'cash_required' // there is cash to collect and the action does not say how much
  | 'amount_over_due'
  | 'reason_required'
  | 'note_required'
  | 'request_id_reused'
  | 'server_error'

export type LoginErrorCode = 'invalid_body' | 'invalid_credentials' | 'too_many_attempts' | 'email_needed' | 'server_error'

// ---------------------------------------------------------------------------------------------------------------------
// Answers of /api/rider/*
// ---------------------------------------------------------------------------------------------------------------------

export interface RiderBranch {
  id: string
  name: string
  address: string | null
  phone: string | null
}

export interface RiderProfile {
  id: string
  firstName: string
  lastName: string | null
  /** The branches they deliver for, by name; empty = none yet, they see no free order */
  branches: RiderBranch[]
}

export interface RiderLoginAnswer {
  token: string
  rider: RiderProfile
}

/** What every form of an order carries. No customer data. */
export interface RiderOrderBase {
  id: string
  /** Shown as #ABC123, the same as on the restaurant's board */
  number: string
  status: OrderStatusCode
  branch: { id: string; name: string }
  area: string | null
  createdAt: string
  /** Units to carry */
  pieces: number
  /** Cash to collect at the door, 0 when it is paid */
  cashDue: number
}

export interface RiderOrderLine {
  id: string
  name: string
  variant: string | null
  quantity: number
  options: string[]
  notes: string | null
  gift: boolean
}

/** An order of this rider: open, or delivered less than half an hour ago. */
export interface RiderOrder extends RiderOrderBase {
  access: 'full'
  total: number
  /** paid: nothing to collect; cash: collect cashDue; unpaid_online: an online payment that never arrived, ask the restaurant */
  payment: 'paid' | 'cash' | 'unpaid_online'
  customer: { name: string | null; phones: string[] }
  address: { key: string; label: string; value: string }[]
  /** The address as one text for a maps app */
  mapQuery: string
  notes: string | null
  lines: RiderOrderLine[]
  /** Version of the assignment, sent back with every action */
  assignedAt: string | null
  pickedUpAt: string | null
  /** The restaurant gave it (false: the rider took it) */
  assignedByRestaurant: boolean
  problem: { code: string; note: string | null; at: string } | null
  /** The restaurant's latest answer to a problem of this assignment */
  restaurantNote: { text: string; at: string } | null
  deliveredAt: string | null
  collected: RiderCollectionView | null
}

/** Any other order the rider may know about: no customer data. */
export interface RiderOrderLimited extends RiderOrderBase {
  access: 'limited'
  why: 'free' | 'delivered' | 'cancelled' | 'passed' | 'closed'
  deliveredAt: string | null
  collected: RiderCollectionView | null
}

export type RiderOrderView = RiderOrder | RiderOrderLimited

export interface RiderCollectionView {
  amount: number
  due: number
  /** The restaurant still has to look at it */
  toCheck: boolean
}

export interface RiderDoneOrder extends RiderOrderBase {
  deliveredAt: string
  collected: RiderCollectionView | null
}

export interface RiderDeliveries {
  /** The server's clock: ages are computed from it, not from the phone's */
  now: string
  currency: string
  rider: RiderProfile
  free: RiderOrderBase[]
  mine: RiderOrder[]
  /** Delivered by this rider since 06:00 in Doha, latest first */
  done: RiderDoneOrder[]
}

/** Body of POST /api/rider/orders/[id]/[action]. */
export interface RiderActionBody {
  /** Made once per action by the app and sent again with every retry: the action is applied once */
  requestId: string
  /** `assignedAt` of the order the rider was looking at */
  assignedAt?: string | null
  /** The phone's time of the action, when it could not be sent at once */
  happenedAt?: string
  /** deliver: cash for the order, without the tip; required when there is cash to collect */
  amount?: number | null
  /** deliver: a ShortReason; problem: a DeliveryProblem */
  reason?: string | null
  note?: string | null
}

export interface RiderActionAnswer {
  order: RiderOrderView
  /** The action had already been received */
  repeated: boolean
  /** The order could not be closed by this rider any more: the cash is recorded and the restaurant will check it */
  cashToCheck: boolean
}
