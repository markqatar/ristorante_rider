// Per `node --test`: gli stessi alias di tsconfig.json, estensione .ts compresa, e i moduli del telefono sostituiti da
// quelli finti di test/phone.ts
import { existsSync, statSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const roots = { '~/': new URL('../src/', import.meta.url), '@/': new URL('../site/', import.meta.url) }
const phone = new URL('../test/phone.ts', import.meta.url).href
const PHONE = new Set(['react-native', 'expo', 'expo-crypto', 'expo-localization', 'expo-secure-store', '@react-native-async-storage/async-storage'])
const isFile = (path) => existsSync(path) && statSync(path).isFile()

registerHooks({
  resolve(specifier, context, next) {
    if (PHONE.has(specifier)) return next(phone, context)
    const root = roots[specifier.slice(0, 2)]
    const base = root ? new URL(specifier.slice(2), root) : specifier.startsWith('.') ? new URL(specifier, context.parentURL) : null
    const path = base && fileURLToPath(base)
    const file = path && [path, `${path}.ts`, `${path}/index.ts`].find(isFile)
    if (file?.endsWith('.json')) return { ...next(pathToFileURL(file).href, context), importAttributes: { type: 'json' } }
    return next(file ? pathToFileURL(file).href : specifier, context)
  },
})
