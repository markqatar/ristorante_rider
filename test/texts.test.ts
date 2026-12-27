import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { CHECK_REASONS, DELIVERY_PROBLEMS, SHORT_REASONS } from '@/lib/rider/types'
import { compareWithSite } from '../dev/site.mjs'

const file = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
type Tree = { [key: string]: string | Tree }
const flat = (o: Tree, at = ''): [string, string][] =>
  Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[at + k, v] as [string, string]] : flat(v, `${at}${k}.`)))
const texts = (locale: string) => new Map(flat(JSON.parse(file(`../src/texts/${locale}.json`))))
const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join()

test('moduli copiati dal sito aggiornati (altrimenti: npm run site)', (t) => {
  const { site, missing, stale } = compareWithSite()
  if (missing) return t.skip(`NON CONTROLLATO, sito non trovato in ${site}`)
  assert.deepEqual(stale.map((s) => s.copy), [])
})

test('testi: stesse chiavi e stesse variabili nelle tre lingue, nessuno vuoto', () => {
  const it = texts('it')
  for (const locale of ['en', 'ar']) {
    const other = texts(locale)
    assert.deepEqual([...other.keys()], [...it.keys()], locale)
    for (const [key, value] of other) {
      assert.ok(value.trim(), `${locale} ${key}`)
      assert.equal(vars(value), vars(it.get(key)!), `${locale} ${key}`)
    }
  }
})

test('ogni testo usato esiste e ogni testo è usato, anche quelli scelti da un codice', () => {
  const dir = new URL('../src/', import.meta.url)
  const code = (readdirSync(dir, { recursive: true }) as string[])
    .filter((f) => /\.tsx?$/.test(f))
    .map((f) => readFileSync(new URL(f.split('/').map(encodeURIComponent).join('/'), dir), 'utf8'))
    .join('\n')
  const known = new Set(texts('it').keys())
  const sections = new Set([...known].map((k) => k.split('.')[0]))
  const used = new Set([...code.matchAll(/['"`]([a-zA-Z]+(?:\.[a-zA-Z_]+)+)['"`]/g)].map((m) => m[1]).filter((k) => sections.has(k.split('.')[0])))
  assert.deepEqual([...used].filter((k) => !known.has(k)), [])

  // I codici che il server può mandare: l'elenco viene dai suoi tipi
  const types = file('../site/lib/rider/types.ts')
  const codes = [...types.split('export type RiderErrorCode =')[1].split('\n\n')[0].matchAll(/'(\w+)'/g)].map((m) => m[1])
  assert.ok(codes.length > 10 && CHECK_REASONS.length > 0)
  const why = [...types.match(/why: (.+)\n/)![1].matchAll(/'(\w+)'/g)].map((m) => m[1])
  for (const key of [
    ...codes.map((c) => `error.${c}`), 'error.offline', ...DELIVERY_PROBLEMS.map((c) => `problem.${c}`), ...SHORT_REASONS.map((c) => `deliver.reason_${c}`),
    ...why.map((c) => `order.why_${c}`), ...['pickup', 'deliver', 'problem'].map((c) => `notice.refused_${c}`), ...['onTheWay', 'ready', 'kitchen'].map((c) => `order.${c}`),
    ...['free', 'mine'].map((c) => `list.${c}`), ...['reason', 'note'].flatMap((c) => [`deliver.${c}Needed`, `problem.${c}Needed`]),
    ...['invalid_credentials', 'too_many_attempts', 'email_needed', 'offline', 'failed'].map((c) => `login.${c}`),
  ]) {
    assert.ok(known.has(key), key)
    used.add(key)
  }
  assert.deepEqual([...known].filter((k) => !used.has(k)), [])
})
