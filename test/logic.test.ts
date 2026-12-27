import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cashByBranch, cashProblem, changesBetween, mapsUrl, minutesSince, parseAmount, readyTogether } from '~/logic/orders'
import { actionBody, nextAction, readOutcome, withOrder, withQueue, type QueuedAction } from '~/logic/queue'
import { base, deliveries, limited, NOW, order } from './fixtures'

const action = (orderId: string, kind: QueuedAction['kind'], more: Partial<QueuedAction> = {}): QueuedAction => ({
  requestId: `${orderId}-${kind}`, riderId: 'r1', riderName: 'Ahmed', orderId, number: orderId, kind, assignedAt: null, happenedAt: NOW, amount: null, due: 85, reason: null, note: null, ...more,
})
const ids = (list: { id: string }[]) => list.map((o) => o.id)

test('importi: virgola, punto, cifre arabe; niente segni, lettere o tre decimali', () => {
  for (const [text, value] of [['85', 85], ['85,5', 85.5], ['85.50', 85.5], ['٨٥٫٥٠', 85.5], ['0', 0], [' 12 ', 12], ['85.', 85]] as const) assert.equal(parseAmount(text), value, text)
  for (const text of ['', '-5', '8a', '1.234', '1,000.50', '.5', '12345678']) assert.equal(parseAmount(text), null, text)
})

test('incasso: stesse regole del server', () => {
  assert.equal(cashProblem(85, 85, null, ''), null)
  assert.equal(cashProblem(85, 84.5, null, ''), null, 'il resto che manca non chiede un motivo')
  assert.equal(cashProblem(85, 84, null, ''), 'reason')
  assert.equal(cashProblem(85, 0, 'partial', ''), null)
  assert.equal(cashProblem(85, 0, 'other', '  '), 'note')
  assert.equal(cashProblem(85, 90, null, ''), 'over')
  assert.equal(cashProblem(85, null, null, ''), 'amount')
})

test('cambiamenti: dati dal ristorante, liberi nuovi, spariti; mai ciò che ha fatto il rider', () => {
  const before = deliveries({ free: [base('f1')], mine: [order('m1'), order('m2'), order('m3')] })
  const after = deliveries({
    free: [base('f1'), base('f2'), base('m3')], mine: [order('m1'), order('n1', { assignedByRestaurant: true }), order('f1')],
    done: [{ ...base('m2'), deliveredAt: NOW, collected: null }],
  })
  const { assigned, free, gone } = changesBetween(before, after)
  assert.deepEqual([ids(assigned), ids(free), ids(gone)], [['n1'], ['f2'], ['m3']])
})

test('coda: un ordine alla volta, nell’ordine giusto; fermo uno, gli altri vanno', () => {
  const queue = [action('a', 'pickup', { riderId: 'altro' }), action('b', 'pickup'), action('b', 'deliver'), action('c', 'pickup')]
  assert.equal(nextAction(queue, 'r1', new Set())?.requestId, 'b-pickup')
  assert.equal(nextAction(queue, 'r1', new Set(['b']))?.requestId, 'c-pickup')
  assert.equal(nextAction(queue, 'r1', new Set(['b', 'c'])), null)
})

test('richiesta: importo solo con contanti, ora solo se è passato del tempo', () => {
  const now = Date.parse(NOW)
  assert.deepEqual(actionBody(action('a', 'pickup'), now), { requestId: 'a-pickup', assignedAt: null })
  assert.equal(actionBody(action('a', 'pickup'), now + 60_000).happenedAt, NOW)
  assert.deepEqual(actionBody(action('a', 'deliver', { amount: 0, reason: 'partial' }), now), { requestId: 'a-deliver', assignedAt: null, amount: 0, reason: 'partial' })
})

test('risposta: nel dubbio si riprova, un rifiuto è solo un codice del server', () => {
  assert.deepEqual(readOutcome(null, null), { kind: 'retry', offline: true })
  for (const status of [408, 429, 500, 502, 503]) assert.equal(readOutcome(status, { error: 'x' }).kind, 'retry', String(status))
  assert.equal(readOutcome(200, null).kind, 'retry', 'pagina di accesso di un wi-fi')
  assert.equal(readOutcome(403, null).kind, 'retry')
  assert.equal(readOutcome(401, { error: 'session_ended' }).kind, 'session')
  assert.deepEqual(readOutcome(409, { error: 'not_yours', order: null }), { kind: 'refused', error: 'not_yours', order: null })
  assert.equal(readOutcome(200, { order: order('a'), cashToCheck: true, repeated: false }).kind, 'done')
})

test('vista: le azioni in coda si vedono subito, quelle di un altro rider no', () => {
  const data = deliveries({ mine: [order('a'), order('b'), order('c')] })
  const view = withQueue(data, [
    action('a', 'pickup'), action('a', 'deliver', { amount: 85 }), action('b', 'pickup'), action('b', 'problem', { reason: 'refused' }), action('c', 'pickup', { riderId: 'altro' }),
  ])
  assert.deepEqual([ids(view.mine), ids(view.done), [...view.waiting]], [['b', 'c'], ['a'], ['a', 'b']])
  assert.deepEqual([view.mine[0].pickedUpAt, view.mine[0].problem?.code, view.mine[1].pickedUpAt], [NOW, 'refused', null])
  assert.deepEqual(view.done[0].collected, { amount: 85, due: 85, toCheck: false })
})

test('ordine appena risposto: va nella lista giusta', () => {
  const data = deliveries({ free: [base('a')], mine: [order('b')] })
  assert.deepEqual([ids(withOrder(data, order('a')).free), ids(withOrder(data, order('a')).mine)], [[], ['b', 'a']])
  assert.deepEqual(ids(withOrder(data, order('b', { status: 'DELIVERED', deliveredAt: NOW })).done), ['b'])
  assert.deepEqual(ids(withOrder(data, limited('b', 'cancelled', { status: 'CANCELLED' })).mine), [])
  const passed = withOrder(data, limited('b', 'passed', { status: 'DELIVERED', deliveredAt: NOW }))
  assert.deepEqual([ids(passed.mine), ids(passed.done)], [[], []], 'consegnato da un altro: non è fra i suoi')
})

test('insieme: solo pronte, non ritirate, della stessa filiale', () => {
  const [a, b, c, d, e] = [order('a'), order('b'), order('c', { status: 'PREPARING' }), order('d', { branch: { id: 'b2', name: 'x' } }), order('e', { pickedUpAt: NOW })]
  assert.deepEqual(ids(readyTogether(a, [a, b, c, d, e])), ['b'])
})

test('contanti di oggi per filiale, minuti, navigatore', () => {
  const done = (id: string, amount: number, branch = { id: 'b1', name: 'B' }) => ({ ...base(id, { branch }), deliveredAt: NOW, collected: { amount, due: 85, toCheck: false } })
  assert.deepEqual(cashByBranch([done('a', 0.1), done('b', 0.2), done('c', 5, { id: 'b2', name: 'A' }), { ...done('d', 0), collected: null }]), [{ id: 'b2', name: 'A', amount: 5 }, { id: 'b1', name: 'B', amount: 0.3 }])
  assert.equal(minutesSince('2026-12-27T16:41:30.000Z', Date.parse(NOW)), 18)
  assert.equal(mapsUrl('google', 'Via 1, Città'), 'https://www.google.com/maps/dir/?api=1&destination=Via%201%2C%20Citt%C3%A0&travelmode=driving')
})
