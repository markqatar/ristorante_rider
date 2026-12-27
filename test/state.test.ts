import assert from 'node:assert/strict'
import { test } from 'node:test'
import { queueOf } from '~/logic/queue'
import { base, deliveries, order } from './fixtures'
import { keychain, memory, phone } from './phone'
import { server } from './server'

// Una storia sola, in ordine: lo stato dell'app è uno per processo.
const { start, signIn, signOut, changeLanguage } = await import('~/state/session')
const { act, refresh, release, take, tick } = await import('~/state/work')
const { getState } = await import('~/state/store')

const saved = () => JSON.parse(memory.get('queue') ?? '[]') as { requestId: string; kind: string }[]
const mine = (id: string) => getState().data!.mine.find((o) => o.id === id)!
const settle = () => new Promise((resolve) => setTimeout(resolve, 5))

test('avvio senza accesso; un token rimasto da un’installazione precedente non vale', async () => {
  keychain.set('session', JSON.stringify({ token: 'vecchio', riderId: 'r1' }))
  await start()
  assert.deepEqual([getState().phase, getState().locale, keychain.has('session')], ['out', 'it', false])
})

test('accesso: rifiuti con il loro codice, poi l’elenco', async () => {
  assert.deepEqual(await signIn('ahmed', 'no'), { ok: false, error: 'invalid_credentials', minutes: 1 })
  server.net = 'offline'
  assert.equal((await signIn('ahmed', 'giusta') as { error: string }).error, 'offline')
  server.net = 'ok'
  server.data = deliveries({ free: [base('a'), base('b')], mine: [order('m')] })
  assert.deepEqual(await signIn(' ahmed ', 'giusta'), { ok: true })
  await settle()
  assert.deepEqual([getState().phase, getState().data?.free.length, getState().data?.mine.length], ['in', 2, 1])
})

test('prendi: subito nelle sue; già presa: rifiuto; risposta persa: lo dice l’elenco; senza rete: niente', async () => {
  assert.deepEqual(await take('a'), { ok: true })
  assert.ok(mine('a'))
  assert.deepEqual(await take('nessuno'), { ok: false, error: 'taken' })
  server.net = 'offline'
  assert.deepEqual(await take('b'), { ok: false, error: 'offline' })
  assert.equal(saved().length, 0, 'prendi non va in coda')
  // La richiesta arriva, la risposta no; la lettura dopo sì
  server.net = 'lost'
  const taking = take('b')
  await settle()
  server.net = 'ok'
  const result = await taking
  if (!result.ok) await refresh()
  assert.ok(mine('b'))
})

test('senza rete: salvate, visibili, poi inviate una volta sola e nell’ordine giusto', async () => {
  server.net = 'offline'
  await act(mine('a'), { kind: 'pickup' })
  await act(mine('a'), { kind: 'pickup' })
  await act(mine('a'), { kind: 'deliver', amount: 85, reason: null, note: null })
  assert.deepEqual(saved().map((a) => a.kind), ['pickup', 'deliver'])
  assert.equal(getState().offline, true)
  // Il server riceve ma le risposte si perdono: si ripete con la stessa chiave
  server.net = 'lost'
  await tick()
  server.net = 'ok'
  const before = server.actions().length
  await tick()
  const sent = server.actions().slice(before - 1).filter((r) => r.path.includes('/a/'))
  assert.deepEqual(sent.map((r) => r.path.split('/').pop()), ['pickup', 'pickup', 'deliver'])
  assert.equal(sent[0].body!.requestId, sent[1].body!.requestId)
  assert.equal(server.applied.filter((id) => id === sent[0].body!.requestId).length, 1)
  assert.deepEqual([saved(), getState().data!.done.map((o) => [o.id, o.collected?.amount])], [[], [['a', 85]]])
})

test('server in errore: l’ordine resta in coda, gli altri partono lo stesso', async () => {
  server.net = 503
  await act(mine('b'), { kind: 'pickup' })
  assert.equal(saved().length, 1)
  server.net = 'ok'
  await tick()
  assert.equal(saved().length, 0)
})

test('una lettura cominciata prima di un’azione non la cancella', async () => {
  let go = () => {}
  server.hold = new Promise((resolve) => { go = resolve })
  const reading = refresh()
  await settle()
  server.hold = null
  await act(mine('m'), { kind: 'pickup' })
  assert.ok(mine('m').pickedUpAt)
  go()
  await reading
  assert.ok(mine('m').pickedUpAt, 'l’elenco vecchio è stato scartato')
})

test('rifiuto: avviso con il motivo e l’ordine esce dall’elenco alla lettura dopo', async () => {
  const gone = mine('m')
  server.data = { ...server.data, mine: server.data.mine.filter((o) => o.id !== 'm') }
  await act(gone, { kind: 'deliver', amount: 85, reason: null, note: null })
  await settle()
  const notice = getState().notices.find((n) => n.id === 'order:m')!
  assert.deepEqual([notice.text, notice.error, saved().length], ['notice.refused_deliver', 'not_yours', 0])
  assert.equal(getState().data!.mine.some((o) => o.id === 'm'), false)
})

test('nuovo ordine dal ristorante: vibra e lo dice; uno sparito anche', async () => {
  const before = phone.vibrations
  server.data = { ...server.data, mine: [...server.data.mine, order('n', { assignedByRestaurant: true })] }
  await refresh()
  assert.ok(phone.vibrations > before && getState().notices.some((n) => n.text === 'notice.assigned'))
  server.data = { ...server.data, mine: server.data.mine.filter((o) => o.id !== 'n') }
  await refresh()
  await settle()
  assert.equal(getState().notices.find((n) => n.id === 'order:n')!.text, 'notice.gone')
})

test('accesso scaduto con azioni in coda: restano, un altro rider non le invia, lo stesso sì', async () => {
  server.net = 'offline'
  await act(mine('b'), { kind: 'deliver', amount: 85, reason: null, note: null })
  assert.equal(await signOut(), false, 'uscire le lascerebbe sul telefono')
  server.net = 'ok'
  server.tokens.clear()
  await tick()
  assert.deepEqual([getState().phase, getState().ended, getState().data, keychain.has('session'), memory.has('deliveries')], ['out', true, null, false, false])
  assert.equal(saved().length, 1)
  await signIn('altro', 'giusta')
  await settle()
  assert.deepEqual([saved().length, queueOf(getState().queue, 'r2').length], [1, 0])
  assert.equal(await signOut(), true)
  await signIn('ahmed', 'giusta')
  await settle()
  assert.deepEqual([saved().length, getState().data!.done.map((o) => o.id)], [0, ['b', 'a']])
})

test('lascia, lingua con riavvio, uscita', async () => {
  server.data = { ...server.data, mine: [order('z')] }
  await refresh()
  server.net = 'offline'
  assert.deepEqual(await release(mine('z')), { ok: false, error: 'offline' })
  server.net = 'ok'
  await changeLanguage('en')
  assert.deepEqual([getState().locale, phone.restarts], ['en', 0])
  await changeLanguage('ar')
  assert.equal(phone.restarts, 1)
  assert.equal(await signOut(), true)
  assert.deepEqual([server.tokens.size > 0 && [...server.tokens.values()].includes('r1'), keychain.has('session')], [false, false])
})
