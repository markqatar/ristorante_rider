import type { OrderStatusCode, RiderDeliveries, RiderOrder, RiderOrderBase } from '@/lib/rider/types'
import { checkAmount, type AmountCheck } from '@/lib/rider/rules'

/** Che cosa è cambiato nell'elenco da solo, cioè senza che il rider abbia fatto niente. */
export interface Changes {
  /** Date dal ristorante */
  assigned: RiderOrder[]
  /** Nuove da prendere */
  free: RiderOrderBase[]
  /** Non sono più sue e non le ha consegnate: passate a un altro, annullate, chiuse dal ristorante */
  gone: RiderOrder[]
}

export function changesBetween(before: RiderDeliveries, after: RiderDeliveries): Changes {
  const ids = (list: readonly { id: string }[]) => new Set(list.map((o) => o.id))
  const [mineBefore, knownBefore, still] = [ids(before.mine), ids([...before.free, ...before.mine]), ids([...after.mine, ...after.done])]
  return {
    assigned: after.mine.filter((o) => !mineBefore.has(o.id) && o.assignedByRestaurant),
    free: after.free.filter((o) => !knownBefore.has(o.id)),
    gone: before.mine.filter((o) => !still.has(o.id)),
  }
}

/** Minuti passati da un'ora del server. */
export const minutesSince = (iso: string, serverNow: number): number => Math.max(0, Math.floor((serverNow - Date.parse(iso)) / 60_000))

/** 20:14, sull'orologio del telefono. */
export function clockTime(iso: string): string {
  const d = new Date(iso)
  return [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}

/** In cucina finché non è pronto; poi conta solo se è già con il rider. */
export const isReady = (status: OrderStatusCode): boolean => status === 'READY' || status === 'OUT_FOR_DELIVERY'

/** Le altre consegne pronte della stessa filiale: chi parte le porta via insieme. */
export const readyTogether = (order: RiderOrder, mine: readonly RiderOrder[]): RiderOrder[] =>
  mine.filter((o) => o.id !== order.id && o.branch.id === order.branch.id && o.pickedUpAt === null && isReady(o.status))

/** «85», «85,50», «٨٥٫٥٠»: come lo scrive la tastiera del telefono. null = non è un importo. */
export function parseAmount(text: string): number | null {
  const latin = text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٫,]/g, '.')
    .replace(/\s/g, '')
  return /^\d{1,7}(\.\d{0,2})?$/.test(latin) ? Number(latin) : null
}

export type CashProblem = 'amount' | 'over' | 'reason' | 'note' | null

/** Che cosa manca per registrare l'incasso, con le stesse regole del server. */
export function cashProblem(due: number, amount: number | null, reason: string | null, note: string): CashProblem {
  const check: AmountCheck = amount === null ? 'invalid' : checkAmount(due, amount)
  if (check === 'invalid') return 'amount'
  if (check === 'over') return 'over'
  if (check !== 'short') return null
  if (!reason) return 'reason'
  return reason === 'other' && !note.trim() ? 'note' : null
}

/** Contanti presi oggi, per filiale: a fine turno ciascuna conta i suoi. */
export function cashByBranch(done: RiderDeliveries['done']): { id: string; name: string; amount: number }[] {
  const totals = new Map<string, { id: string; name: string; amount: number }>()
  for (const { branch, collected } of done) {
    if (!collected || collected.amount === 0) continue
    const total = totals.get(branch.id) ?? { ...branch, amount: 0 }
    totals.set(branch.id, { ...total, amount: Math.round((total.amount + collected.amount) * 100) / 100 })
  }
  return [...totals.values()].sort((a, b) => a.name.localeCompare(b.name))
}

export type MapsApp = 'google' | 'apple' | 'waze'

/** Collegamenti https: aprono l'app se c'è, altrimenti il browser. */
export function mapsUrl(app: MapsApp, place: string): string {
  const q = encodeURIComponent(place)
  if (app === 'apple') return `https://maps.apple.com/?daddr=${q}&dirflg=d`
  if (app === 'waze') return `https://waze.com/ul?q=${q}&navigate=yes`
  return `https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=driving`
}
