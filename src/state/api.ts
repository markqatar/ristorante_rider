// Le richieste al server del sito. L'app non usa cookie: manda il token di chi ha fatto l'accesso e la lingua.

const API = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '')
if (!API) throw new Error('Manca EXPO_PUBLIC_API_URL: indirizzo del sito, vedi README.md')

/** Per strada la rete va e viene: oltre questo si considera assente e si riprova. */
const TIMEOUT_MS = 15_000

const identity: { token: string | null; locale: string } = { token: null, locale: 'en' }

/** Chi fa le richieste d'ora in poi. */
export function identify(next: Partial<typeof identity>): void {
  Object.assign(identity, next)
}

/** `status` null: nessuna risposta (rete assente, tempo scaduto). `body` null: la risposta non era JSON. */
export interface Answer<T> {
  ok: boolean
  status: number | null
  body: T | null
}

export async function call<T>(path: string, { method = 'GET', body }: { method?: 'GET' | 'POST' | 'DELETE'; body?: unknown } = {}): Promise<Answer<T>> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(API + path, {
      method,
      credentials: 'omit',
      cache: 'no-store',
      signal: abort.signal,
      headers: {
        accept: 'application/json',
        'x-rider-locale': identity.locale,
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(identity.token ? { authorization: `Bearer ${identity.token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const json = (await res.json().catch(() => null)) as T | null
    return { ok: res.ok && json !== null, status: res.status, body: json }
  } catch {
    return { ok: false, status: null, body: null }
  } finally {
    clearTimeout(timer)
  }
}
