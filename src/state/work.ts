import { randomUUID } from 'expo-crypto'
import { Vibration } from 'react-native'
import type { RiderActionAnswer, RiderDeliveries, RiderErrorCode, RiderOrder, RiderOrderView } from '@/lib/rider/types'
import { changesBetween } from '~/logic/orders'
import { actionBody, nextAction, readOutcome, withOrder, type QueuedAction } from '~/logic/queue'
import { call } from '~/state/api'
import { writePlain } from '~/state/device'
import { commit, getState, notify, seenAssignment, serverNow } from '~/state/store'

// L'elenco delle consegne e le azioni del rider.

/** Chi sa chiudere l'accesso (session.ts): il server non riconosce più il token. */
let onSessionEnded: () => Promise<void> = async () => {}
export const whenSessionEnds = (handler: () => Promise<void>): void => {
  onSessionEnded = handler
}

/** Aumenta quando cambia chi usa l'app o arriva la risposta a un'azione: una lettura cominciata prima è già vecchia. */
let version = 0
export const outdateReads = (): void => {
  version++
}

let reading: Promise<void> | null = null
/** Rilegge l'elenco; due richieste insieme sono una sola. */
export function refresh(): Promise<void> {
  reading ??= read().finally(() => {
    reading = null
  })
  return reading
}

async function read(): Promise<void> {
  for (;;) {
    const at = version
    const { ok, status, body } = await call<RiderDeliveries>('/api/rider/deliveries')
    if (getState().phase !== 'in') return
    if (at !== version) continue
    if (status === 401) return onSessionEnded()
    if (!ok || !body) return commit({ offline: true })
    return receive(body)
  }
}

function receive(data: RiderDeliveries): void {
  const { data: before, queue, notices } = getState()
  commit({ data, offline: false, clock: Date.parse(data.now) - Date.now(), readAt: Date.now() })
  void writePlain('deliveries', { savedAt: Date.now(), data })
  if (!before || before.rider.id !== data.rider.id) return
  const { assigned, free, gone } = changesBetween(before, data)
  if (assigned.length || gone.length) Vibration.vibrate([0, 400, 200, 400])
  else if (free.length) Vibration.vibrate(400)
  for (const order of assigned) notify({ tone: 'info', text: 'notice.assigned', vars: { number: order.number } }, `order:${order.id}`)
  // Un'azione in coda avrà la sua risposta, o l'ha appena avuta: è più precisa di questa
  const told = (id: string) => queue.some((a) => a.orderId === id) || notices.some((n) => n.id === `order:${id}` && n.error)
  for (const order of gone) if (!told(order.id)) void explainGone(order)
}

async function explainGone(order: RiderOrder): Promise<void> {
  const { body } = await call<RiderOrderView>(`/api/rider/orders/${encodeURIComponent(order.id)}`)
  const why = body?.access === 'limited' ? body.why : null
  const text = why === 'cancelled' ? 'notice.cancelled' : why === 'closed' || why === 'delivered' ? 'notice.closed' : 'notice.gone'
  notify({ tone: 'danger', text, vars: { number: order.number } }, `order:${order.id}`)
}

export const loadOrder = (id: string) => call<RiderOrderView>(`/api/rider/orders/${encodeURIComponent(id)}`)

/** L'ordine appena risposto dal server, subito nell'elenco. */
function place(order: RiderOrderView | null): void {
  outdateReads()
  const { data } = getState()
  if (order && data) commit({ data: withOrder(data, order) })
}

const send = (orderId: string, action: string, body: unknown) =>
  call<RiderActionAnswer>(`/api/rider/orders/${encodeURIComponent(orderId)}/${action}`, { method: 'POST', body })

// --- Prendi e lascia: valgono solo con la risposta del server -----------------------------------------------------------

export type NowResult = { ok: true } | { ok: false; error: RiderErrorCode | 'offline' }

async function now(orderId: string, action: 'take' | 'release', assignedAt?: string | null): Promise<NowResult> {
  const answer = await send(orderId, action, { requestId: randomUUID(), ...(assignedAt !== undefined ? { assignedAt } : {}) })
  const outcome = readOutcome(answer.status, answer.body)
  if (outcome.kind === 'session') {
    await onSessionEnded()
    return { ok: false, error: 'session_ended' }
  }
  if (outcome.kind === 'done') {
    place(outcome.order)
    void refresh()
    return { ok: true }
  }
  // La risposta può essersi persa dopo che il server ha fatto: lo dice l'elenco
  outdateReads()
  await refresh()
  const mine = getState().data?.mine.some((o) => o.id === orderId) ?? false
  if (outcome.kind === 'retry' && !getState().offline && mine === (action === 'take')) return { ok: true }
  return { ok: false, error: outcome.kind === 'refused' ? outcome.error : 'offline' }
}

export const take = (orderId: string): Promise<NowResult> => now(orderId, 'take')
export const release = (order: RiderOrder): Promise<NowResult> => now(order.id, 'release', order.assignedAt)

// --- Ritirato, consegnato, problema: salvate sul telefono, poi inviate -------------------------------------------------

export type Work =
  | { kind: 'pickup' }
  | { kind: 'deliver'; amount: number | null; reason: string | null; note: string | null }
  | { kind: 'problem'; reason: string; note: string | null }

async function saveQueue(queue: QueuedAction[]): Promise<void> {
  commit({ queue })
  await writePlain('queue', queue)
}

/** Registra l'azione e prova a inviarla. Un secondo tocco sulla stessa azione non ne aggiunge un'altra. */
export async function act(order: RiderOrder, work: Work): Promise<void> {
  const { data, queue } = getState()
  if (!data || queue.some((a) => a.orderId === order.id && a.riderId === data.rider.id && a.kind === work.kind)) return
  const action: QueuedAction = {
    requestId: randomUUID(),
    riderId: data.rider.id,
    riderName: data.rider.firstName,
    orderId: order.id,
    number: order.number,
    kind: work.kind,
    assignedAt: order.assignedAt,
    happenedAt: new Date(serverNow()).toISOString(),
    amount: work.kind === 'deliver' ? work.amount : null,
    due: order.cashDue,
    reason: work.kind === 'pickup' ? null : work.reason,
    note: work.kind === 'pickup' ? null : work.note,
  }
  seenAssignment(order.id)
  await saveQueue([...queue, action])
  await flush()
}

let sending = false
/** Invia ciò che è in coda, un'azione alla volta. Senza rete si ferma: riprova `tick`. */
export async function flush(): Promise<void> {
  if (sending) return
  sending = true
  let sent = false
  try {
    const stuck = new Set<string>()
    for (;;) {
      const { phase, riderId, queue } = getState()
      const action = phase === 'in' && riderId ? nextAction(queue, riderId, stuck) : null
      if (!action) break
      const answer = await send(action.orderId, action.kind, actionBody(action, serverNow()))
      const outcome = readOutcome(answer.status, answer.body)
      // L'accesso è cambiato mentre si aspettava: l'azione resta di chi l'ha fatta
      if (getState().riderId !== riderId) break
      if (outcome.kind === 'session') {
        await onSessionEnded()
        break
      }
      if (outcome.kind === 'retry') {
        if (outcome.offline) {
          commit({ offline: true })
          break
        }
        stuck.add(action.orderId)
        continue
      }
      sent = true
      place(outcome.order)
      await saveQueue(getState().queue.filter((a) => a.requestId !== action.requestId))
      const about = { vars: { number: action.number } }
      if (outcome.kind === 'refused') {
        Vibration.vibrate([0, 400, 200, 400])
        notify({ tone: 'danger', text: `notice.refused_${action.kind}`, error: outcome.error, ...about }, `order:${action.orderId}`)
      } else if (outcome.cashToCheck) {
        notify({ tone: 'info', text: 'notice.cashToCheck', ...about }, `order:${action.orderId}`)
      }
    }
  } finally {
    sending = false
  }
  if (sent) void refresh()
}

/** Ogni 20 secondi e tornando sull'app: prima si invia, poi si rilegge. */
export async function tick(): Promise<void> {
  if (getState().phase !== 'in') return
  await flush()
  await refresh()
}
