// Ciò che l'app ha in comune con il sito (repository `ristorante`), copiato in site/ perché questa cartella basti a sé
// stessa: moduli di src/ senza codice server, identici byte per byte (`@/…` nel codice).
//
//   npm run site          riallinea le copie dal sito
//   npm run site:check    fallisce se sono diverse, o se il sito non c'è
//
// Il sito è in ../ristorante; per un'altra posizione, SITE_DIR=… in .env.local.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const app = path.resolve(import.meta.dirname, '..')
const site = path.resolve(app, process.env.SITE_DIR || '../ristorante')

const FILES = ['lib/bidi.ts', 'lib/business-time.ts', 'lib/format.ts', 'lib/rider/rules.ts', 'lib/rider/types.ts']

export function compareWithSite() {
  const pairs = FILES.map((file) => ({ copy: path.join(app, 'site', file), source: path.join(site, 'src', file) }))
  const missing = pairs.some(({ source }) => !existsSync(source))
  const stale = missing ? [] : pairs.filter(({ copy, source }) => !existsSync(copy) || !readFileSync(copy).equals(readFileSync(source)))
  return { site, missing, stale }
}

if (process.argv[1] === import.meta.filename) {
  const { missing, stale } = compareWithSite()
  const names = stale.map(({ copy }) => path.relative(app, copy)).join(', ')
  if (missing) {
    console.error(`Il sito non è in ${site}, o non ha ancora la parte dei rider: indicare SITE_DIR in .env.local.`)
    process.exitCode = 1
  } else if (process.argv.includes('--check')) {
    console.log(stale.length ? `Copie diverse dal sito: ${names}. Riallinearle con: npm run site` : 'Copie uguali al sito.')
    process.exitCode = stale.length ? 1 : 0
  } else {
    for (const { copy, source } of stale) {
      mkdirSync(path.dirname(copy), { recursive: true })
      writeFileSync(copy, readFileSync(source))
    }
    console.log(stale.length ? `Aggiornate: ${names}` : 'Copie già uguali al sito.')
  }
}
