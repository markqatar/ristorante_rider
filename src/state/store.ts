import type { RiderDeliveries } from '@/lib/rider/types'
import type { QueuedAction } from '~/logic/queue'
import type { Locale } from '~/texts'

// Lo stato dell'app, uno solo e fuori dai componenti: una risposta può arrivare quando la schermata che l'ha chiesta non
// c'è più. session.ts e work.ts lo cambiano, app.tsx lo legge.

/** Da leggere e chiudere: qualcosa è andato diversamente da come il rider lo aveva lasciato. */
export interface Notice {
  id: string
  tone: 'info' | 'danger'
  /** Chiave del testo e variabili: cambiando lingua cambia anche l'avviso */
  text: string
  vars?: Record<string, string>
  /** Codice di rifiuto del server: aggiunge il motivo */
  error?: string
}

export interface State {
  phase: 'starting' | 'out' | 'in'
  locale: Locale
  riderId: string | null
  /** L'accesso è finito senza che il rider sia uscito */
  ended: boolean
  /** null: non ancora letto da quando è entrato */
  data: RiderDeliveries | null
  /** Orologio del server meno quello del telefono */
  clock: number
  /** Ora del telefono dell'ultimo elenco letto */
  readAt: number
  /** L'ultima lettura non è riuscita: ciò che si vede può essere vecchio */
  offline: boolean
  /** Di tutti i rider passati da questo telefono */
  queue: QueuedAction[]
  notices: Notice[]
}

let state: State = { phase: 'starting', locale: 'en', riderId: null, ended: false, data: null, clock: 0, readAt: 0, offline: false, queue: [], notices: [] }
const listeners = new Set<() => void>()

export const getState = (): State => state
export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export function commit(next: Partial<State>): void {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

export const serverNow = (): number => Date.now() + state.clock

export function notify(notice: Omit<Notice, 'id'>, id: string): void {
  commit({ notices: [...state.notices.filter((n) => n.id !== id), { ...notice, id }] })
}
export const dismissNotice = (id: string): void => commit({ notices: state.notices.filter((n) => n.id !== id) })
/** «Ti ha dato questa consegna» ha finito il suo compito quando il rider la apre o la fa avanzare. */
export function seenAssignment(orderId: string): void {
  if (state.notices.some((n) => n.id === `order:${orderId}` && n.text === 'notice.assigned')) dismissNotice(`order:${orderId}`)
}
