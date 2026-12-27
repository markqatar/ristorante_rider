// Un telefono finto per provare lo stato dell'app con `node --test`: memoria, portachiavi, vibrazione, lingua.
import { randomUUID as uuid } from 'node:crypto'

export const memory = new Map<string, string>()
export const keychain = new Map<string, string>()
export const phone = { vibrations: 0, restarts: 0, language: 'it' }

// react-native
export const Vibration = { vibrate: () => void phone.vibrations++ }
export const I18nManager = {
  isRTL: false,
  allowRTL: () => {},
  forceRTL: (rtl: boolean) => {
    I18nManager.isRTL = rtl
  },
}
// expo, expo-crypto, expo-localization
export const reloadAppAsync = async () => void phone.restarts++
export const randomUUID = uuid
export const getLocales = () => [{ languageCode: phone.language }]
// expo-secure-store
export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 1
export const getItemAsync = async (key: string) => keychain.get(key) ?? null
export const setItemAsync = async (key: string, value: string) => void keychain.set(key, value)
export const deleteItemAsync = async (key: string) => void keychain.delete(key)
// @react-native-async-storage/async-storage
const storage = {
  getItem: async (key: string) => memory.get(key) ?? null,
  setItem: async (key: string, value: string) => void memory.set(key, value),
  removeItem: async (key: string) => void memory.delete(key),
}
export default storage
