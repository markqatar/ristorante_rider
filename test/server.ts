import type { RiderDeliveries, RiderOrder } from '@/lib/rider/types'
import { base, deliveries, order as fullOrder } from './fixtures'

// Un server finto: tiene gli ordini di un rider, applica ogni requestId una volta e può perdere le risposte.
process.env.EXPO_PUBLIC_API_URL = 'http://server.test'

interface Request { method: string; path: string; body: Record<string, unknown> | null; token: string | null }

export const server = {
  data: deliveries(),
  /** Token validi e di chi sono */
  tokens: new Map<string, string>(),
  requests: [] as Request[],
  /** offline: la richiesta non arriva; lost: arriva, ma la risposta si perde; un numero: quello stato, senza corpo */
  net: 'ok' as 'ok' | 'offline' | 'lost' | number,
  applied: [] as string[],
  /** Trattiene la prossima lettura dell'elenco finché non la si lascia andare */
  hold: null as Promise<void> | null,
  actions: () => server.requests.filter((r) => /\/(take|release|pickup|deliver|problem)$/.test(r.path)),
}

const json = (status: number, body: unknown) => new Response(body === null ? null : JSON.stringify(body), { status })

function act(id: string, action: string, body: Record<string, unknown>): Response {
  const requestId = String(body.requestId)
  const order = server.data.mine.find((o) => o.id === id)
  if (!server.applied.includes(requestId)) {
    if (action === 'take') {
      const free = server.data.free.find((o) => o.id === id)
      if (!free) return json(409, { error: 'taken', order: null })
      server.data = { ...server.data, free: server.data.free.filter((o) => o !== free), mine: [...server.data.mine, fullOrder(id)] }
    } else if (!order) return json(409, { error: 'not_yours', order: null })
    else if (action === 'pickup') replace({ ...order, status: 'OUT_FOR_DELIVERY', pickedUpAt: server.data.now })
    else if (action === 'deliver') {
      const collected = { amount: Number(body.amount ?? 0), due: order.cashDue, toCheck: false }
      server.data = { ...server.data, mine: server.data.mine.filter((o) => o !== order), done: [{ ...base(id), status: 'DELIVERED', deliveredAt: server.data.now, collected }, ...server.data.done] }
    }
    server.applied.push(requestId)
  }
  const now = server.data.mine.find((o) => o.id === id)
  const done = server.data.done.find((o) => o.id === id)
  return json(200, { order: now ?? { ...done, access: 'limited', why: 'delivered' }, repeated: false, cashToCheck: false })
}
const replace = (order: RiderOrder) => {
  server.data = { ...server.data, mine: server.data.mine.map((o) => (o.id === order.id ? order : o)) }
}

globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
  const path = String(url).replace('http://server.test', '')
  const headers = init.headers as Record<string, string>
  const token = headers.authorization?.replace('Bearer ', '') ?? null
  const request: Request = { method: init.method ?? 'GET', path, body: init.body ? JSON.parse(String(init.body)) : null, token }
  await Promise.resolve()
  if (server.net === 'offline') throw new TypeError('rete assente')
  server.requests.push(request)
  if (typeof server.net === 'number') return json(server.net, null)
  const answer = await respond(request)
  if (server.net === 'lost') throw new TypeError('risposta persa')
  return answer
}) as typeof fetch

async function respond({ method, path, body, token }: Request): Promise<Response> {
  if (path === '/api/rider/session' && method === 'POST') {
    const rider = body!.login === 'altro' ? 'r2' : 'r1'
    if (body!.password !== 'giusta') return json(401, { error: 'invalid_credentials' })
    const next = `token-${server.tokens.size + 1}`
    server.tokens.set(next, rider)
    return json(200, { token: next, rider: { ...server.data.rider, id: rider } })
  }
  const rider = token ? server.tokens.get(token) : undefined
  if (!rider) return json(401, { error: 'session_ended' })
  if (path === '/api/rider/session') {
    server.tokens.delete(token!)
    return new Response(null, { status: 204 })
  }
  if (path === '/api/rider/deliveries') {
    const answer: RiderDeliveries = rider === 'r1' ? server.data : deliveries({ rider: { ...server.data.rider, id: rider } })
    if (server.hold) await server.hold
    return json(200, answer)
  }
  const [, id, action] = path.match(/^\/api\/rider\/orders\/([^/]+)(?:\/(\w+))?$/) ?? []
  return action ? act(id, action, body!) : json(404, { error: 'not_found' })
}
