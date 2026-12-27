import type { RiderDeliveries, RiderOrder, RiderOrderBase, RiderOrderLimited } from '@/lib/rider/types'

export const NOW = '2026-12-27T17:00:00.000Z'
const branch = { id: 'b1', name: 'Filiale 1' }

export const base = (id: string, more: Partial<RiderOrderBase> = {}): RiderOrderBase => ({
  id, number: id.toUpperCase(), status: 'READY', branch, area: 'Zona', createdAt: '2026-12-27T16:40:00.000Z', pieces: 2, cashDue: 85, ...more,
})
export const order = (id: string, more: Partial<RiderOrder> = {}): RiderOrder => ({
  ...base(id), access: 'full', total: 85, payment: 'cash', customer: { name: 'Cliente', phones: ['55500001'] }, address: [], mapQuery: 'Via 1',
  notes: null, lines: [], assignedAt: '2026-12-27T16:50:00.000Z', pickedUpAt: null, assignedByRestaurant: false, problem: null, restaurantNote: null,
  deliveredAt: null, collected: null, ...more,
})
export const limited = (id: string, why: RiderOrderLimited['why'], more: Partial<RiderOrderLimited> = {}): RiderOrderLimited => ({
  ...base(id), access: 'limited', why, deliveredAt: null, collected: null, ...more,
})
export const deliveries = (more: Partial<RiderDeliveries> = {}): RiderDeliveries => ({
  now: NOW, currency: 'QAR', rider: { id: 'r1', firstName: 'Ahmed', lastName: null, branches: [{ ...branch, address: null, phone: null }] },
  free: [], mine: [], done: [], ...more,
})
