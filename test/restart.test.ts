import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deliveries, order } from './fixtures'
import { keychain, memory } from './phone'
import { server } from './server'

// L'app riaperta dopo essere stata chiusa senza rete, con un incasso ancora da inviare.
const { start } = await import('~/state/session')
const { tick } = await import('~/state/work')
const { getState } = await import('~/state/store')

test('riapertura senza rete: si vede l’ultimo elenco, l’incasso è salvo e parte quando torna', async () => {
  const data = deliveries({ mine: [order('a', { pickedUpAt: '2026-12-27T16:55:00.000Z' }), order('b')] })
  server.data = data
  server.tokens.set('t', 'r1')
  memory.set('installed', 'true')
  memory.set('language', '"it"')
  memory.set('deliveries', JSON.stringify({ savedAt: Date.now() - 60_000, data }))
  const happenedAt = new Date(Date.now() - 120_000).toISOString()
  memory.set('queue', JSON.stringify([{ requestId: 'k1', riderId: 'r1', riderName: 'Ahmed', orderId: 'a', number: 'A', kind: 'deliver', assignedAt: null, happenedAt, amount: 80, due: 85, reason: 'partial', note: null }]))
  keychain.set('session', JSON.stringify({ token: 't', riderId: 'r1' }))
  server.net = 'offline'
  await start()
  assert.deepEqual([getState().phase, getState().offline, getState().data?.mine.map((o) => o.id)], ['in', true, ['a', 'b']])
  server.net = 'ok'
  await tick()
  const [sent] = server.actions()
  assert.deepEqual([sent.body!.requestId, sent.body!.amount, sent.body!.reason], ['k1', 80, 'partial'])
  assert.deepEqual([getState().queue, getState().offline, server.data.done.map((o) => o.collected?.amount)], [[], false, [80]])
})
