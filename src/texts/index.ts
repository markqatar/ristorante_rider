import ar from './ar.json'
import en from './en.json'
import it from './it.json'

const TEXTS = { it, en, ar }
export type Locale = keyof typeof TEXTS

/** Nella propria lingua, come le cerca chi non capisce quella di adesso. */
export const LANGUAGES: readonly { code: Locale; name: string }[] = [
  { code: 'it', name: 'Italiano' },
  { code: 'en', name: 'English' },
  { code: 'ar', name: 'العربية' },
]

export const isLocale = (code: string): code is Locale => Object.hasOwn(TEXTS, code)
export const isRtlLocale = (code: Locale): boolean => code === 'ar'

export type Translate = (key: string, vars?: Record<string, string | number>) => string

/** `fallback`: la chiave da usare quando la prima non c'è (un codice che questa versione dell'app non conosce). */
export function findText(locale: Locale, key: string): string | null {
  let found: unknown = TEXTS[locale]
  for (const part of key.split('.')) found = found && typeof found === 'object' ? (found as Record<string, unknown>)[part] : undefined
  return typeof found === 'string' ? found : null
}

export const translator =
  (locale: Locale): Translate =>
  (key, vars) => {
    let text = findText(locale, key) ?? key
    for (const [name, value] of Object.entries(vars ?? {})) text = text.replaceAll(`{{${name}}}`, String(value))
    return text
  }
