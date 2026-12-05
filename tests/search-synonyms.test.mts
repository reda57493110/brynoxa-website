// Shop search (Dec 2026): words meaning the same thing in EN / FR / Arabic / Darija find the same
// products ("screen" = "écran" = "شاشة" = monitor); a search with no exact match ("screen lenovo"
// when no Lenovo is sold) shows related products and says so; the search box follows the same rules.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as server from '../backend/src/utils/searchWords.ts'
import * as shop from '../frontend/src/lib/searchWords.ts'

const root = path.resolve(import.meta.dirname, '..')
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8')

test('the shop and the server use the same words', () => {
  assert.deepEqual(shop.SEARCH_SYNONYMS, server.SEARCH_SYNONYMS)
  for (const w of ['screen', 'Écran', 'شاشة', 'souris', 'laptops', 'hp', 'clé']) {
    assert.deepEqual(shop.searchAlternatives(w), server.searchAlternatives(w), w)
  }
})

test('words meaning the same thing', () => {
  const alts = (w: string) => server.searchAlternatives(w)
  for (const w of ['screen', 'screens', 'ecran', 'Écran', 'moniteur', 'شاشة']) assert.ok(alts(w).includes('monitor'), `${w} → monitor`)
  assert.ok(alts('monitor').includes('écran') && alts('monitor').includes('ecran'), 'with and without accents')
  assert.ok(alts('souris').includes('mouse') && alts('ماوس').includes('mouse'))
  assert.ok(alts('casque').includes('headset') && alts('ecouteurs').includes('headphones'))
  assert.ok(alts('portable').includes('laptop') && alts('لابتوب').includes('laptop'))
  assert.deepEqual(alts('laptops'), alts('laptop'), 'plural')
  assert.deepEqual(alts('hp'), ['hp'], 'a word without synonyms stays itself')
  assert.deepEqual(alts('clés'), ['clé', 'cle'], 'as typed and without accents, plural cut')
  // No word belongs to two groups (one meaning per word)
  const seen = new Map<string, number>()
  server.SEARCH_SYNONYMS.forEach((g, i) => g.forEach((w) => {
    const k = server.foldWord(w)
    assert.ok(!seen.has(k) || seen.get(k) === i, `"${w}" is in two groups`)
    seen.set(k, i)
  }))
})

test('the server: every word with its synonyms; no exact match → related products, said so', () => {
  const svc = read('backend/src/services/catalog.service.ts')
  assert.ok(svc.includes("const rx = new RegExp(searchAlternatives(word).map(escapeRegex).join('|'), 'i');"))
  assert.ok(svc.includes('if (result.total > 0 || query.admin || words.length < 2) return result;'), 'only for shop searches of 2+ words with no result')
  assert.ok(svc.includes('const kept = words.filter((_, i) => found[i]);'), 'the words that match nothing are left out')
  assert.ok(svc.includes('related: { words: final.words, dropped: words.filter((w) => !final.words.includes(w)) }'))
  assert.ok(read('backend/src/controllers/catalog.controller.ts').includes("...('related' in result && result.related ? { related: result.related } : {}),"))
  assert.ok(read('api/v1/products.js').includes('...(result.related ? { related: result.related } : {}),'), 'the Vercel function too')
})

test('the shop and the search box say when products are related, in 3 languages', () => {
  const shopPage = read('frontend/src/pages/store/Shop.tsx')
  assert.ok(shopPage.includes("t('shop.relatedTitle', { missing: products.data.meta.related.dropped.join(' ') })") && shopPage.includes("t('shop.relatedBody', { words: products.data.meta.related.words.join(' '), missing: products.data.meta.related.dropped.join(' ') })"))
  assert.ok(shopPage.includes("href={whatsappHref(t('shop.relatedAsk', { q: filters.q }))}"), 'ask on WhatsApp for what is not sold')
  // Every {placeholder} of the notice texts is given by the page (no raw {missing} on screen)
  for (const l of ['en', 'fr', 'ar']) {
    const block = read(`frontend/src/i18n/${l}.ts`).split('\n  shop: {')[1].split('\n  },')[0]
    for (const k of ['relatedTitle', 'relatedBody']) {
      const text = new RegExp(`\\n {4}${k}: '([^\\n]*)'`).exec(block)![1]
      const call = shopPage.slice(shopPage.indexOf(`t('shop.${k}'`)).split(')}')[0]
      for (const [, name] of text.matchAll(/\{(\w+)\}/g)) assert.ok(call.includes(`${name}:`), `${l}: shop.${k} needs {${name}}`)
    }
  }
  const box = read('frontend/src/components/layout/SearchBox.tsx')
  assert.ok(box.includes("results.data?.related ? t('searchBox.related', { missing: results.data.related }) : t('searchBox.products')"))
  assert.ok(box.includes('.map(searchAlternatives)'), 'categories found by synonyms ("screen" → Monitors)')
  for (const l of ['en', 'fr', 'ar']) {
    const text = read(`frontend/src/i18n/${l}.ts`)
    for (const k of ['relatedTitle', 'relatedBody', 'relatedAsk', 'relatedAskButton']) assert.match(text.split('\n  shop: {')[1].split('\n  },')[0], new RegExp(`\\n {4}${k}: '`), `${l}: shop.${k}`)
    assert.match(text.split('\n  searchBox: {')[1].split('\n  },')[0], /\n {4}related: '/, `${l}: searchBox.related`)
  }
})
