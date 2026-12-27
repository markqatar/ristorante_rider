import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'

// Ciò che resta sul telefono. Nel portachiavi il token dell'accesso; nella memoria dell'app il resto. Una memoria
// illeggibile vale come vuota.

type PlainKey =
  | 'language'
  | 'restarted-for'
  /** L'app è già stata aperta su questo telefono: il portachiavi di iOS sopravvive alla disinstallazione */
  | 'installed'
  /** Azioni non ancora arrivate al server */
  | 'queue'
  /** L'ultimo elenco letto, per chi riapre l'app senza rete: contiene dati dei clienti, scade presto */
  | 'deliveries'

export interface SavedSession {
  token: string
  riderId: string
}

/** Leggibile anche a telefono bloccato, mai copiata su un altro telefono. */
const SECURE: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }

const parse = <T>(raw: string | null): T | null => {
  try {
    return raw === null ? null : (JSON.parse(raw) as T)
  } catch {
    return null
  }
}

export const readSession = async (): Promise<SavedSession | null> => parse<SavedSession>(await SecureStore.getItemAsync('session', SECURE).catch(() => null))

/** Se il portachiavi non salva, l'accesso vale finché l'app resta aperta. */
export const writeSession = (value: SavedSession | null): Promise<void> =>
  (value === null ? SecureStore.deleteItemAsync('session', SECURE) : SecureStore.setItemAsync('session', JSON.stringify(value), SECURE)).catch(() => {})

export const readPlain = async <T>(key: PlainKey): Promise<T | null> => parse<T>(await AsyncStorage.getItem(key).catch(() => null))

export const writePlain = (key: PlainKey, value: unknown): Promise<void> =>
  (value === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, JSON.stringify(value))).catch(() => {})
