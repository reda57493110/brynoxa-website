// Admin → Catalog → Photos: every photo of products, categories and brands, where it is kept
// (Cloudinary, the database, an outside link) and its real size — read from Cloudinary's list or
// the database — heaviest first; Cloudinary photos nothing uses are counted.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, dist, setTestEnv } = require('./_helpers.cjs');
setTestEnv();

const cfg = require(dist('config/cloudinary'));
const { Product } = require(dist('models/Product'));
const { Category } = require(dist('models/Category'));
const { Brand } = require(dist('models/Brand'));
const { StoredImage } = require(dist('models/StoredImage'));
const lib = require(dist('services/photoLibrary.service'));

const lean = (v) => ({ select: () => ({ lean: async () => v }) });
const CLOUD = 'https://res.cloudinary.com/demo/image/upload/v1/brynoxa/';
const DB = '/api/v1/images/' + 'a'.repeat(24);

test('each photo: where it is kept and its real size, heaviest first; unused Cloudinary photos counted', async () => {
  cfg.cloudinaryConfigured = true;
  cfg.cloudinary.api.resources = async () => ({
    resources: [
      { public_id: 'brynoxa/big', bytes: 2_500_000, width: 3000, height: 4000, format: 'jpg' },
      { public_id: 'brynoxa/cat', bytes: 300_000, width: 1280, height: 853, format: 'webp' },
      { public_id: 'brynoxa/old', bytes: 700_000, width: 800, height: 600, format: 'jpg' },
    ],
  });
  Product.find = () => lean([
    { _id: 'p1', name: 'PC', images: [{ url: `${CLOUD}big.jpg`, isPrimary: true }, { url: DB }] },
    { _id: 'p2', name: 'Mouse', images: [{ url: 'https://images.pexels.com/photos/1/x.jpeg' }] },
  ]);
  Category.find = () => lean([{ _id: 'c1', name: 'Laptops', image: `${CLOUD}cat.webp` }]);
  Brand.find = () => lean([]);
  StoredImage.find = () => lean([{ _id: 'a'.repeat(24), size: 1_200_000, contentType: 'image/jpeg' }]);

  const r = await lib.photoLibrary();
  assert.deepEqual(r.items.map((i) => [i.ownerName, i.store, i.bytes]), [
    ['PC', 'cloudinary', 2_500_000],
    ['PC', 'database', 1_200_000],
    ['Laptops', 'cloudinary', 300_000],
    ['Mouse', 'outside', null],
  ]);
  assert.deepEqual([r.items[0].width, r.items[0].height, r.items[0].format, r.items[0].primary], [3000, 4000, 'jpg', true]);
  assert.equal(r.items[1].format, 'jpeg');
  assert.deepEqual(r.summary.all, { count: 4, bytes: 4_000_000 });
  assert.deepEqual(r.summary.cloudinary, { count: 2, bytes: 2_800_000 });
  assert.deepEqual(r.summary.database, { count: 1, bytes: 1_200_000 });
  assert.equal(r.summary.outside.count, 1);
  assert.equal(r.summary.big, 2, 'over 1 MB');
  assert.deepEqual(r.summary.unused, { count: 1, bytes: 700_000 }, 'brynoxa/old is used by nothing');
});

test('wired: route (product readers), sidebar under Catalog, page, texts in 3 languages', () => {
  const routes = fs.readFileSync(path.join(ROOT, 'backend/src/routes/commerce.routes.ts'), 'utf8');
  assert.ok(routes.includes("router.get('/admin/photos', requireAuth, requirePermission('products:read'), misc.photoLibrary);"));
  const fe = (p) => fs.readFileSync(path.join(ROOT, 'frontend/src', p), 'utf8');
  assert.ok(fe('components/layout/AdminSidebar.tsx').includes("{ to: '/admin/photos', label: 'nav.photos', icon: 'camera', group: 'group.catalog' }"));
  assert.ok(fe('lib/permissions.ts').includes("'/admin/photos': 'products:read',"));
  assert.ok(fe('app/router.tsx').includes('<Route path="photos" element={<S><AdminPhotos /></S>} />'));
  const t = fe('i18n/adminText/photos.ts');
  const keys = (l) => [...t.slice(t.indexOf(`export const ${l}`)).split(/\nexport const /)[0].matchAll(/\n {2}'(photos\.[^']+)':/g)].map((m) => m[1]).sort();
  assert.deepEqual(keys('fr'), keys('en'));
  assert.deepEqual(keys('ar'), keys('en'));
});
