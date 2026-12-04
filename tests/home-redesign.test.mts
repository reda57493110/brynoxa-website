// Home page rebuilt from zero (Nov 2026) in the style of the big Moroccan PC shops, in Brynoxa's
// colours: category menu + deals banner + photo tiles, promises strip, title + round categories,
// Deals of the moment, Our selection (tabs), Signature banner, products by category, budgets,
// setups band, brands.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const src = (p: string) => fs.readFileSync(path.join(root, 'frontend/src', p), 'utf8');

test('order of the sections; one main title', () => {
  const home = src('pages/store/Home.tsx');
  const marks = ['<HomeHero', '<HomeTrustBar />', '<HomeIntro', '<HomeDealsBlock', '<HomeSelection', '<HomeSignatureBanner', '<HomeCategoryTabs', '<HomeBudgetCards', '<HomeSetupsBand />', '<HomeHelpBand />'];
  const pos = marks.map((m) => home.indexOf(m));
  assert.ok(pos.every((p, i) => p > 0 && (i === 0 || p > pos[i - 1])), marks.map((m, i) => `${m}: ${pos[i]}`).join('\n'));
  const all = ['components/home/HomeHero.tsx', 'components/home/HomeBlocks.tsx', 'components/home/HomeHeroSlider.tsx', 'pages/store/Home.tsx'].map(src).join('\n');
  assert.equal((all.match(/<h1/g) || []).length, 1, 'one main title');
  assert.ok(src('components/home/HomeBlocks.tsx').includes('<h1 id="home-hero-heading"'));
});

test('admin choices still feed the page: deals banner, top picks, deals, new arrivals, Signature, budgets', () => {
  const home = src('pages/store/Home.tsx');
  for (const k of [
    'deals={deals.products}',
    'useHomeRows([...deals.products, ...(featured.data ?? []), ...(carousel.data ?? [])])',
    'const topPicks = unique([...(featured.data ?? []), ...(carousel.data ?? [])])',
    'picks={topPicks}',
    'newArrivals={rows.newArrivals}',
    '<HomeDealsBlock products={rows.deals} />',
    '<HomeSignatureBanner products={rows.signature} />',
    '<HomeBudgetCards budgets={rows.budgets} />',
  ]) assert.ok(home.includes(k), k);
  assert.ok(home.includes('(p, i, all) => all.findIndex((q) => q._id === p._id) === i'), 'no product twice');
});

test('top of the page: category menu (chips on phones), the banner, two photo tiles', () => {
  const hero = src('components/home/HomeHero.tsx');
  assert.ok(hero.includes("t('home.allCategories')"));
  assert.ok(hero.includes('lg:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_16rem]'));
  assert.ok(hero.includes('to="/shop?onSale=true"') && hero.includes('to="/setups"'));
  const s = src('components/home/HomeHeroSlider.tsx');
  assert.match(s, /export const SLIDE_MS = 6000/);
  for (const k of ['onMouseEnter={() => setPaused(true)}', 'onFocusCapture={() => setPaused(true)}', 'onTouchEnd=', 'role="tablist"', 'inert={!active}']) assert.ok(s.includes(k), k);
});

test('product cards: sticker, photo, brand, name, specs, stock, price, a cart button; rows never move by themselves', () => {
  const card = src('components/home/HomeShopCard.tsx');
  for (const k of ['useAddToCart(product)', 'keySpecs(product, locale, 3)', '<StockLine', "t('home.badgeNew')", "t('home.badgeTop')", 'aria-label={`${t(\'common.addToCart\')}: ${product.name}`}']) assert.ok(card.includes(k), k);
  const shelf = src('components/home/HomeShelf.tsx');
  assert.ok(shelf.includes('snap-x snap-mandatory'), 'swipe / scroll by hand');
  assert.doesNotMatch(shelf, /setInterval|requestAnimationFrame/, 'no automatic movement');
  assert.ok(shelf.includes("t('home.scrollPrev')") && shelf.includes("t('home.scrollNext')"));
});

test('Our selection: three tabs; Best sellers loads only when opened', () => {
  const b = src('components/home/HomeBlocks.tsx');
  assert.ok(b.includes("productsApi.list({ sort: 'popular', inStock: true, limit: 10 })"));
  assert.ok(b.includes("enabled: tab === 'best'"));
  assert.ok(b.includes('role="tablist" aria-label={t(\'home.selectionTitle\')}'));
});

test('products by category: one request per opened tab, in stock only', () => {
  const b = src('components/home/HomeBlocks.tsx');
  assert.ok(b.includes('productsApi.list({ category: active!.slug, inStock: true, limit: 12 })'));
  assert.ok(src('pages/store/Home.tsx').includes('<HomeCategoryTabs categories={homeCategories.slice(0, 6)} />'));
});

test('no "Our brands" section any more (home page and admin board)', () => {
  assert.ok(!src('pages/store/Home.tsx').includes('HomeBrands'));
  assert.ok(!src('components/home/HomeBlocks.tsx').includes('export function HomeBrands'));
  assert.ok(!src('components/admin/HomeLayoutBoard.tsx').includes("tr('products.board.brands')"));
});

test('promises strip: cash on delivery, delivery, returns, WhatsApp; no warranty length promised', () => {
  const bar = src('components/home/HomeTrustBar.tsx');
  for (const to of ["to: '/services/cash-on-delivery'", "to: '/services/home-delivery'", "to: '/services/returns'", 'href: whatsappHref()']) assert.ok(bar.includes(to), to);
  assert.doesNotMatch(bar.replace(/\/\*[\s\S]*?\*\//g, ''), /warranty/i, 'the product page says each product own warranty');
});

test('texts in the three languages', () => {
  const keys = [
    'trustLabel', 'trustCodTitle', 'trustCodBody', 'trustDeliveryTitle', 'trustDeliveryBody', 'trustReturnsTitle', 'trustReturnsBody', 'trustHelpTitle', 'trustHelpBody',
    'prevDeal', 'nextDeal', 'allCategories', 'promoSetupTitle', 'dealsMomentTitle', 'selectionTitle', 'tabPicks', 'tabNew', 'tabBest', 'badgeNew', 'badgeTop',
    'catProductsTitle', 'catSeeAll', 'setupsBandTitle', 'setupsBandBody', 'scrollPrev', 'scrollNext',
  ];
  for (const l of ['en', 'fr', 'ar']) {
    const t = src(`i18n/${l}.ts`);
    for (const k of keys) assert.ok(t.includes(`    ${k}: '`), `${l}: ${k}`);
  }
});

test('the old home pieces are gone', () => {
  for (const f of ['HeroBackdrop', 'HomeDeals', 'HomeBudget', 'HomeSignature', 'HomeSetups', 'HomeProductRow']) {
    assert.ok(!fs.existsSync(path.join(root, `frontend/src/components/home/${f}.tsx`)), f);
  }
  assert.doesNotMatch(src('index.css'), /hero-showroom|hero-band/);
  assert.doesNotMatch(src('components/home/HomeSpotlight.tsx'), /HomeSpotlightCard|HomeSpotlightSkeleton/);
});

test('cards: another photo on hover, compare button, "Free delivery" by the same rule as the cart', () => {
  const card = src('components/home/HomeShopCard.tsx');
  assert.ok(card.includes("hover && 'sm:group-hover:opacity-0'"), 'second photo only on computers');
  assert.ok(card.includes('aria-pressed={compared}'));
  assert.ok(card.includes('deliveryAlwaysIncluded(s) || (s.freeShippingMin > 0 && price >= s.freeShippingMin)'));
  for (const l of ['en', 'fr', 'ar']) assert.ok(src(`i18n/${l}.ts`).includes('    freeDelivery: \''), l);
});

test('sections rise in on scroll, never hidden without the observer, for people who ask for less motion, or in print', () => {
  const home = src('pages/store/Home.tsx');
  assert.ok(home.includes("if (typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return"));
  assert.ok(home.includes(`'[data-reveal=""], [data-reveal="wait"]'`), 'still-waiting sections are watched again (React restarts the effect in development)');
  assert.ok(home.includes("el.getBoundingClientRect().top > window.innerHeight ? 'wait' : 'in'"), 'only sections below the screen wait');
  const css = src('index.css');
  assert.match(css, /\[data-reveal='wait'\] \{\s+opacity: 0;/);
  assert.match(css, /@media print \{\s+\[data-reveal='wait'\]/);
});

test('help band: WhatsApp with the question written in, and the shop phone from Settings', () => {
  const b = src('components/home/HomeBlocks.tsx');
  assert.ok(b.includes("href={whatsappHref(t('home.helpBandMessage'))}"));
  assert.ok(b.includes('href={CONTACT.phone.href}'));
  assert.ok(src('pages/store/Home.tsx').includes('<HomeHelpBand />'));
  for (const l of ['en', 'fr', 'ar']) {
    const t = src(`i18n/${l}.ts`);
    for (const k of ['helpBandTitle', 'helpBandBody', 'helpBandWhatsapp', 'helpBandMessage', 'dealsSaveUpTo']) assert.ok(t.includes(`    ${k}: '`), `${l}: ${k}`);
  }
});

test('banner: a small photo and the price of each deal under it (computers)', () => {
  const s = src('components/home/HomeHeroSlider.tsx');
  assert.ok(s.includes("sizedImageUrl(primaryImage(p), 120)"));
  assert.ok(s.includes('{formatCurrency(p.price)}</span>'));
});

test('light mode: the Brynoxa cards turn light with dark text, no grid squares or shapes inside', () => {
  const read = (p: string) => fs.readFileSync(path.join(root, 'frontend/src', p), 'utf8')
  const css = read('index.css')
  assert.match(css, /html:not\(\.dark\) \.ink \{[^}]*--color-white: #0c1218;[^}]*background: var\(--bg-elevated\);/, 'a plain white card, "white" text becomes dark')
  assert.match(css, /html:not\(\.dark\) \.ink \.ink-glow \{\s*display: none;/, 'no cyan glow in light mode')
  assert.ok(css.includes('html:not(.dark) .ink [class*="hover:bg-[rgb(0_194_255"]:hover {\n  background-color: var(--bg-muted);'.replace(/\n/g, css.includes('\r\n') ? '\r\n' : '\n')), 'grey on hover, not light blue')
  const blocks = read('components/home/HomeBlocks.tsx')
  assert.match(blocks, /export const SIGNATURE_PHOTO_LIGHT =\s*'https:\/\/images\.pexels\.com\/photos\/28228017\//, 'Signature: a bright desk photo in light mode')
  assert.ok(blocks.includes('className="absolute inset-0 hidden h-full w-full object-cover dark:block"'), 'the dark setup photo only in dark mode, at full strength')
  assert.match(blocks, /src=\{SIGNATURE_PHOTO_LIGHT\}[^>]*dark:hidden/)
  const slider = read('components/home/HomeHeroSlider.tsx')
  assert.ok(slider.includes("contain ? 'photo-stage aspect-[4/3] w-full sm:aspect-[5/4]' : 'w-full bg-[#0b1116] sm:w-fit sm:max-w-full sm:justify-self-end'"), 'phones: the photo edge to edge at the top of the card; a packshot keeps its light frame')
  assert.match(slider, /@max-\[24rem\]:sr-only/, 'View product becomes an arrow when the text side is narrow')
  assert.ok(css.includes(String.raw`html:not(.dark) .ink .text-\[var\(--brand\)\]`), 'a darker cyan stays readable on the light card')
  assert.match(css, /html:not\(\.dark\) \.ink \.ink-shade-x/)
  assert.doesNotMatch(css, /ink-shade-y/, 'no photo uses the vertical shade any more: removed')
  const files = ['components/home/HomeBlocks.tsx', 'components/home/HomeHero.tsx', 'components/home/HomeHeroSlider.tsx', 'pages/store/Setups.tsx']
  let cards = 0
  for (const f of files) {
    const s = read(f)
    for (const m of s.matchAll(/className="([^"]*bg-\[#0[57]0[8a]0[bd]\][^"]*)"/g)) {
      if (/\babsolute\b/.test(m[1]) && !/\binset-0\b/.test(m[1])) continue
      assert.match(m[1], /(^|\s)ink(\s|$)/, `${f}: every dark card follows light mode`)
      cards++
    }
    assert.doesNotMatch(s, /background-size:4[04]px/, `${f}: no grid squares`)
    assert.doesNotMatch(s, /text-\[#9be8ff\]/,`${f}: no pale cyan text`)
  }
  assert.ok(cards >= 8, String(cards))
  assert.doesNotMatch(read('components/home/HomeBlocks.tsx'), /name="tag" size=\{130\}/, 'no big tag shape in the deals card')
})

test('section photos: the deals card, Signature and the help band each have their own (free Pexels photos)', () => {
  const blocks = fs.readFileSync(path.join(root, 'frontend/src/components/home/HomeBlocks.tsx'), 'utf8')
  for (const id of ['30265371', '28842075', '8204402']) assert.ok(blocks.includes(`images.pexels.com/photos/${id}/`), id)
  assert.ok(blocks.includes('<img src={DEALS_PHOTO}'), 'deals card photo')
  // Photos are never covered: no fade, no tint, no darkening — the text sits beside / under them
  for (const banned of ['ink-shade-y', 'ink-shade-x', 'brightness-[0.85]', 'opacity-95 dark:block']) assert.ok(!blocks.includes(banned), banned)
  const hero = fs.readFileSync(path.join(root, 'frontend/src/components/home/HomeHero.tsx'), 'utf8')
  const tile = hero.slice(hero.indexOf('function PromoTile'), hero.indexOf('export function HomeHero'))
  assert.ok(!tile.includes('ink-shade'), 'the tiles beside the banner: photo on top, text under it')
  assert.ok(blocks.includes('src={HELP_PHOTO}'), 'the advisor in the help band')
})

test('top banner: up to 8 products (shop and server agree); the small pictures scroll; the photo never pushes them out', () => {
  const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8')
  assert.ok(read('frontend/src/hooks/useHomeDeals.ts').includes('export const MAX_HOME_DEALS = 8'))
  assert.ok(read('backend/src/validators/schemas.ts').includes('homeDeals: z.array(z.string().max(24)).max(8).optional(),'))
  const slider = read('frontend/src/components/home/HomeHeroSlider.tsx')
  assert.ok(slider.includes('flex min-w-0 flex-1 gap-1.5 overflow-x-auto'), 'the row scrolls')
  assert.ok(slider.includes('row.scrollTo({ left:'), 'the chosen one stays in view')
  assert.ok(slider.includes('max-h-[16rem] w-full object-cover sm:max-h-[19rem] sm:w-auto sm:max-w-full lg:max-h-[24rem]'), 'the photo height is capped (whole photo, sharp)')
})

test('computers: bigger banner photo; Our selection 4 a row (bigger photos)', () => {
  const slider = src('components/home/HomeHeroSlider.tsx')
  assert.ok(slider.includes('lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.45fr)] lg:gap-5 lg:p-5'), 'the photo gets most of the banner')
  const grid = src('components/home/HomeShelf.tsx')
  assert.ok(grid.includes('lg:grid-cols-4 [&::-webkit-scrollbar]:hidden') && !grid.includes('xl:grid-cols-5'), '4 a row, never 5')
})
