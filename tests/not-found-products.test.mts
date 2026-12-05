// 404 page (Dec 2026): products to carry on shopping — the closest matches to the broken address
// (an old product link), otherwise the best sellers; texts in the 3 languages; still kept out of Google.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { searchSteps, wordsFromPath } from '../frontend/src/lib/notFoundWords.ts'

const root = path.resolve(import.meta.dirname, '..')
const src = (p: string) => fs.readFileSync(path.join(root, 'frontend/src', p), 'utf8')

test('words to search from a broken address', () => {
  assert.equal(wordsFromPath('/product/asus-tuf-gaming-a15'), 'asus tuf gaming a15')
  assert.equal(wordsFromPath('/fr/category/ecrans'), 'ecrans')
  assert.equal(wordsFromPath('/product/msi-stealth-16-studio-2024-black'), 'msi stealth 16 studio', 'the first 4 words: brand and model')
  assert.equal(wordsFromPath('/ar/product/%D8%B4%D8%A7%D8%B4%D8%A9'), 'شاشة', 'Arabic addresses')
  assert.equal(wordsFromPath('/product/64b0000000000000000000ab'), '', 'ids say nothing')
  assert.equal(typeof wordsFromPath('/%E0%A4%A'), 'string', 'a broken % sequence does not crash')
  assert.equal(wordsFromPath('/'), '')
})

test('fewer words when the whole address finds nothing', () => {
  assert.deepEqual(searchSteps('razer headset old'), ['razer headset old', 'razer headset', 'razer'])
  assert.deepEqual(searchSteps('razer headset'), ['razer headset', 'razer'])
  assert.deepEqual(searchSteps('ecrans'), ['ecrans'])
  assert.deepEqual(searchSteps(''), [])
  assert.ok(src('pages/store/NotFound.tsx').includes('for (const q of searchSteps(words)) {'))
})

test('an old product link shows the 404 page with suggestions, not "check your connection"', () => {
  const page = src('pages/store/ProductDetail.tsx')
  assert.ok(page.includes('if (axios.isAxiosError(e) && e.response?.status === 404) return null'), 'missing product = no data, not an error (no retries)')
  assert.ok(page.includes('if (!product.data) return <NotFound />'))
  assert.ok(page.includes('<QueryErrorState'), 'a real network problem still offers Retry')
})

test('the page: matches first, best sellers otherwise, never indexed', () => {
  const page = src('pages/store/NotFound.tsx')
  assert.ok(page.includes('productsApi.list({ q, inStock: true, limit: SHOWN })'))
  assert.ok(page.includes("queryKey: ['products', 'home-best']"), 'the same best sellers as the home page (shared cache)')
  assert.ok(page.includes('enabled: !words || guessed.isError || (guessed.isSuccess && guessed.data.length === 0)'), 'best sellers only when needed')
  assert.ok(page.includes("{matched ? t('notFound.maybe') : t('notFound.popular')}"))
  assert.ok(page.includes('noIndex: true'))
  for (const l of ['en', 'fr', 'ar']) {
    const block = src(`i18n/${l}.ts`).split('\n  notFound: {')[1].split('\n  },')[0]
    assert.match(block, /\n {4}maybe: '/, `${l}: maybe`)
    assert.match(block, /\n {4}popular: '/, `${l}: popular`)
  }
})
