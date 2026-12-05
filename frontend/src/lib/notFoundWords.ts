/** 404 page: what the broken address was about, to suggest the closest products. */
// Parts of an address that say nothing about what the visitor wanted
const SKIP = new Set(['product', 'products', 'category', 'categories', 'shop', 'fr', 'ar', 'en', 'www', 'html', 'php', 'index'])

/**
 * Words to search from a broken address: "/product/asus-tuf-a15-old" → "asus tuf a15 old".
 * Letters and numbers only, the first 4 words (brand and model come first), so an old product link still finds its closest match.
 */
export function wordsFromPath(pathname: string) {
  let path = pathname
  try {
    path = decodeURIComponent(pathname)
  } catch {
    /* a broken % sequence: keep it as written */
  }
  const words = path
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 2 && !SKIP.has(w) && !/^[a-f0-9]{16,}$/.test(w))
  return words.slice(0, 4).join(' ')
}

/** Searches to try, widest match last: all the words, then fewer from the end (at most 3 tries). */
export function searchSteps(words: string) {
  const list = words.split(' ').filter(Boolean)
  return [...new Set([list, list.slice(0, 2), list.slice(0, 1)].map((w) => w.join(' ')).filter(Boolean))]
}
