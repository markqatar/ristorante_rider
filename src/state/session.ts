import { reloadAppAsync } from 'expo'
import { getLocales } from 'expo-localization'
import { I18nManager } from 'react-native'
import type { LoginErrorCode, RiderDeliveries, RiderLoginAnswer } from '@/lib/rider/types'
import { queueOf, type QueuedAction } from '~/logic/queue'
import { call, identify } from '~/state/api'
import { readPlain, readSession, writePlain, writeSession } from '~/state/device'
import { commit, getState } from '~/state/store'
import { outdateReads, refresh, tick, whenSessionEnds } from '~/state/work'
import { isLocale, isRtlLocale, type Locale } from '~/texts'

/** Un elenco salvato più vecchio di così non si mostra più: contiene nomi e indirizzi. */
const SAVED_MAX_AGE_MS = 2 * 60 * 60_000

/** Il verso di lettura è fissato quando l'app parte: per cambiarlo si riavvia. false = già giusto, o già tentato. */
async function restartFor(locale: Locale): Promise<boolean> {
  const rtl = isRtlLocale(locale)
  if (I18nManager.isRTL === rtl) {
    await writePlain('restarted-for', null)
    return false
  }
  if ((await readPlain('restarted-for')) === locale) return false
  await writePlain('restarted-for', locale)
  I18nManager.allowRTL(rtl)
  I18nManager.forceRTL(rtl)
  await reloadAppAsync('Verso di lettura')
  return true
}

let started = false
export async function start(): Promise<void> {
  if (started) return
  started = true
  const [language, installed, queue] = await Promise.all([readPlain<string>('language'), readPlain('installed'), readPlain<QueuedAction[]>('queue')])
  const wanted = language ?? getLocales()[0]?.languageCode ?? ''
  const locale = isLocale(wanted) ? wanted : 'en'
  identify({ locale })
  commit({ locale, queue: Array.isArray(queue) ? queue : [] })
  if (await restartFor(locale)) return
  if (!installed) {
    await writeSession(null)
    await writePlain('installed', true)
  }
  const session = await readSession()
  if (!session) return commit({ phase: 'out' })
  identify({ token: session.token })
  const saved = await readPlain<{ savedAt: number; data: RiderDeliveries }>('deliveries')
  const usable = saved?.data?.rider?.id === session.riderId && Math.abs(Date.now() - saved.savedAt) < SAVED_MAX_AGE_MS
  if (saved && !usable) await writePlain('deliveries', null)
  commit({
    phase: 'in',
    riderId: session.riderId,
    ...(usable ? { data: saved.data, readAt: saved.savedAt, clock: Date.parse(saved.data.now) - saved.savedAt } : {}),
  })
  await tick()
}

export type SignInResult = { ok: true } | { ok: false; error: LoginErrorCode | 'offline'; minutes: number }

export async function signIn(login: string, password: string): Promise<SignInResult> {
  const { status, body } = await call<RiderLoginAnswer & { error?: LoginErrorCode; retryAfterSeconds?: number }>('/api/rider/session', {
    method: 'POST',
    body: { login: login.trim(), password },
  })
  if (status === 200 && body?.token) {
    await writeSession({ token: body.token, riderId: body.rider.id })
    identify({ token: body.token })
    outdateReads()
    // Le azioni in coda di questo rider ripartono da sole
    commit({ phase: 'in', riderId: body.rider.id, ended: false, data: null, offline: false, notices: [] })
    void tick()
    return { ok: true }
  }
  const error = status === null ? 'offline' : body?.error ?? 'server_error'
  return { ok: false, error, minutes: Math.max(1, Math.ceil((body?.retryAfterSeconds ?? 60) / 60)) }
}

async function leave(ended: boolean): Promise<void> {
  identify({ token: null })
  outdateReads()
  commit({ phase: 'out', riderId: null, ended, data: null, offline: false, notices: [] })
  await Promise.all([writeSession(null), writePlain('deliveries', null)])
}

whenSessionEnds(() => leave(true))

/** false: ci sono azioni non ancora arrivate al server, uscire adesso le lascerebbe sul telefono. */
export async function signOut(): Promise<boolean> {
  await tick()
  const { queue, riderId, phase } = getState()
  if (phase !== 'in') return true
  if (queueOf(queue, riderId).length > 0) return false
  await call('/api/rider/session', { method: 'DELETE' })
  await leave(false)
  return true
}

export async function changeLanguage(locale: Locale): Promise<void> {
  await writePlain('language', locale)
  identify({ locale })
  if (await restartFor(locale)) return
  commit({ locale })
  outdateReads()
  if (getState().phase === 'in') await refresh()
}
