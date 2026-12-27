import { createContext, use, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react'
import { AppState } from 'react-native'
import { ltr } from '@/lib/bidi'
import { formatCurrency } from '@/lib/format'
import { queueOf, withQueue, type DeliveriesView } from '~/logic/queue'
import { start } from '~/state/session'
import { getState, subscribe, type State } from '~/state/store'
import { tick } from '~/state/work'
import { findText, translator, type Translate } from '~/texts'

/** Con l'app aperta l'elenco si rilegge ogni 20 secondi. */
const TICK_MS = 20_000

export interface AppValue extends Omit<State, 'queue'> {
  t: Translate
  /** Il testo di un codice del server, anche se questa versione dell'app non lo conosce */
  errorText: (code: string) => string
  money: (amount: number) => string
  /** L'elenco con sopra le azioni in coda; null = non ancora letto */
  view: DeliveriesView | null
  /** Azioni in coda di chi ha fatto l'accesso */
  unsent: number
  /** Chi ha lasciato azioni in coda su questo telefono, per la schermata d'accesso */
  unsentBy: string[]
}

const AppContext = createContext<AppValue | null>(null)

export function useApp(): AppValue {
  const value = use(AppContext)
  if (!value) throw new Error('useApp fuori da AppProvider')
  return value
}

export function AppProvider({ children }: { children: ReactNode }) {
  const state = useSyncExternalStore(subscribe, getState)

  useEffect(() => {
    void start()
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') void tick()
    })
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void tick()
    }, TICK_MS)
    return () => {
      subscription.remove()
      clearInterval(timer)
    }
  }, [])

  const value = useMemo<AppValue>(() => {
    const { queue, ...rest } = state
    const t = translator(state.locale)
    const currency = state.data?.currency ?? 'QAR'
    return {
      ...rest,
      t,
      errorText: (code) => findText(state.locale, `error.${code}`) ?? t('error.server_error'),
      money: (amount) => ltr(formatCurrency(amount, currency)),
      view: state.data && withQueue(state.data, queue),
      unsent: queueOf(queue, state.riderId).length,
      unsentBy: [...new Set(queue.map((a) => a.riderName))],
    }
  }, [state])
  return <AppContext value={value}>{children}</AppContext>
}
