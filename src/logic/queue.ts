import type { RiderActionAnswer, RiderDeliveries, RiderDoneOrder, RiderErrorCode, RiderOrder, RiderOrderView } from '@/lib/rider/types'

// La coda delle azioni che il rider non può aspettare davanti alla porta: ritirato, consegnato, problema. Regole pure.
//
// Un'azione è salvata sul telefono prima di partire e ci resta finché il server non dice com'è andata: ripeterla è innocuo,
// perché il server la riconosce da `requestId`. «Prendi» e «lascia» non sono qui: senza risposta non valgono.

export type QueuedKind = 'pickup' | 'deliver' | 'problem'

export interface QueuedAction {
  /** Fatta una volta per azione, uguale a ogni nuovo tentativo */
  requestId: string
  riderId: string
  riderName: string
  orderId: string
  /** #ABC123, per i messaggi */
  number: string
  kind: QueuedKind
  /** L'assegnazione che il rider aveva davanti */
  assignedAt: string | null
  /** Quando è successo, sull'orologio del server */
  happenedAt: string
  /** deliver: i contanti presi e quelli dovuti */
  amount: number | null
  due: number
  reason: string | null
  note: string | null
}

export const queueOf = (queue: readonly QueuedAction[], riderId: string | null): QueuedAction[] => queue.filter((a) => a.riderId === riderId)

/** La prossima da inviare: le azioni di un ordine partono nell'ordine in cui sono nate, `stuck` sono gli ordini fermi. */
export const nextAction = (queue: readonly QueuedAction[], riderId: string, stuck: ReadonlySet<string>): QueuedAction | null =>
  queue.find((a) => a.riderId === riderId && !stuck.has(a.orderId)) ?? null

/** Il corpo della richiesta. L'ora va solo se è passato del tempo: subito, vale quella del server. */
export function actionBody(a: QueuedAction, serverNow: number): Record<string, unknown> {
  const late = serverNow - Date.parse(a.happenedAt) > 30_000
  return {
    requestId: a.requestId,
    assignedAt: a.assignedAt,
    ...(late ? { happenedAt: a.happenedAt } : {}),
    ...(a.kind === 'deliver' && a.amount !== null ? { amount: a.amount } : {}),
    ...(a.reason ? { reason: a.reason } : {}),
    ...(a.note ? { note: a.note } : {}),
  }
}

export type Outcome =
  | { kind: 'done'; order: RiderOrderView; cashToCheck: boolean }
  | { kind: 'refused'; error: RiderErrorCode; order: RiderOrderView | null }
  /** Nessuna risposta, o il server non ce l'ha fatta: si riprova uguale */
  | { kind: 'retry'; offline: boolean }
  | { kind: 'session' }

/** Che cosa dice la risposta a un'azione. Nel dubbio si riprova: mai buttare via un incasso. */
export function readOutcome(status: number | null, body: unknown): Outcome {
  if (status === null) return { kind: 'retry', offline: true }
  if (status === 401) return { kind: 'session' }
  const answer = body as Partial<RiderActionAnswer> & { error?: unknown } | null
  if (status >= 200 && status < 300) return answer?.order ? { kind: 'done', order: answer.order, cashToCheck: answer.cashToCheck === true } : { kind: 'retry', offline: false }
  // Un rifiuto è un codice nostro; una pagina d'errore di chi sta in mezzo (proxy, wi-fi dell'albergo) non lo è
  if (status >= 400 && status < 500 && status !== 408 && status !== 429 && typeof answer?.error === 'string') {
    return { kind: 'refused', error: answer.error as RiderErrorCode, order: answer.order ?? null }
  }
  return { kind: 'retry', offline: false }
}

/** L'elenco con dentro un ordine appena risposto dal server. */
export function withOrder(data: RiderDeliveries, order: RiderOrderView): RiderDeliveries {
  const free = data.free.filter((o) => o.id !== order.id)
  const others = data.mine.filter((o) => o.id !== order.id)
  if (order.access === 'full' && order.status !== 'DELIVERED' && order.status !== 'CANCELLED') {
    const known = data.mine.some((o) => o.id === order.id)
    return { ...data, free, mine: known ? data.mine.map((o) => (o.id === order.id ? order : o)) : [...data.mine, order] }
  }
  const delivered = order.status === 'DELIVERED' && order.deliveredAt !== null && !(order.access === 'limited' && order.why !== 'delivered')
  const done = data.done.filter((o) => o.id !== order.id)
  return { ...data, free, mine: others, done: delivered ? [doneView(order, order.deliveredAt!, order.collected), ...done] : done }
}

const doneView = (o: RiderOrderView, deliveredAt: string, collected: RiderDoneOrder['collected']): RiderDoneOrder => ({
  id: o.id, number: o.number, status: 'DELIVERED', branch: o.branch, area: o.area, createdAt: o.createdAt, pieces: o.pieces, cashDue: 0, deliveredAt, collected,
})

export interface DeliveriesView extends Omit<RiderDeliveries, 'rider' | 'now'> {
  /** Ordini con un'azione non ancora arrivata al server */
  waiting: ReadonlySet<string>
}

/** Ciò che il rider vede: l'elenco del server con sopra le azioni ancora in coda. */
export function withQueue(data: RiderDeliveries, queue: readonly QueuedAction[]): DeliveriesView {
  let mine: RiderOrder[] = data.mine
  let done = data.done
  const waiting = new Set<string>()
  for (const a of queueOf(queue, data.rider.id)) {
    waiting.add(a.orderId)
    const order = mine.find((o) => o.id === a.orderId)
    if (!order) continue
    if (a.kind === 'deliver') {
      mine = mine.filter((o) => o !== order)
      done = [doneView(order, a.happenedAt, a.amount === null ? null : { amount: a.amount, due: a.due, toCheck: false }), ...done]
      continue
    }
    const next: RiderOrder =
      a.kind === 'pickup'
        ? { ...order, status: 'OUT_FOR_DELIVERY', pickedUpAt: order.pickedUpAt ?? a.happenedAt }
        : { ...order, problem: { code: a.reason ?? 'other', note: a.note, at: a.happenedAt } }
    mine = mine.map((o) => (o === order ? next : o))
  }
  return { currency: data.currency, free: data.free, mine, done, waiting }
}
