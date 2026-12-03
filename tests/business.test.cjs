// Admin → Business: business customers (companies buying from the shop) and suppliers (companies
// the shop buys from). Supplier totals come from the stock receipts by name (any case / spaces),
// names only on receipts appear as "not saved yet", a rename follows on past receipts, purchase
// costs only for staff who may see costs; business customers sorted by what they bought.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, dist, setTestEnv } = require('./_helpers.cjs');
setTestEnv();

const { Supplier, supplierKey } = require(dist('models/Supplier'));
const { SupplierReceipt } = require(dist('models/Inventory'));
const { User } = require(dist('models/User'));
const { Order } = require(dist('models/Order'));
const Settings = require(dist('models/Settings'));
const biz = require(dist('services/business.service'));

const chain = (v) => {
  const q = { select: () => q, sort: () => q, limit: () => q, lean: async () => v };
  return q;
};
const d = (s) => new Date(`2026-${s}T10:00:00Z`);
let receipts;
let cards;
let renamed;

beforeEach(() => {
  receipts = [
    { _id: 'r1', supplier: 'Disway', receivedAt: d('05-02'), lines: [{ qty: 10, unitCost: 3000, name: 'HP 440', product: 'p1' }] },
    { _id: 'r2', supplier: '  disway ', receivedAt: d('11-30'), lines: [{ qty: 2, unitCost: 4000, name: 'HP 440', product: 'p1' }, { qty: 5, name: 'Mouse', product: 'p2' }] },
    { _id: 'r3', supplier: 'Derb  Ghallef', receivedAt: d('07-10'), lines: [{ qty: 3, name: 'Cable', product: 'p3' }] },
  ];
  cards = [{ _id: 's1', name: 'Disway', nameKey: 'disway', isActive: true, city: 'Casablanca' }];
  renamed = null;
  Supplier.find = () => chain(cards);
  Supplier.findOne = (f) => chain(cards.find((c) => c.nameKey === f.nameKey) || null);
  Supplier.exists = async (f) => cards.some((c) => c.nameKey === f.nameKey && (!f._id || c._id !== f._id.$ne));
  SupplierReceipt.find = (f) => chain(f && f.supplier ? receipts.filter((r) => f.supplier.test(r.supplier)) : receipts);
  SupplierReceipt.updateMany = async (f, u) => {
    renamed = { matched: receipts.filter((r) => f.supplier.test(r.supplier)).map((r) => r._id), to: u.$set.supplier };
  };
});

test('a receipt finds its supplier by name, whatever the case or spaces', () => {
  assert.equal(supplierKey('  HP   Maroc '), 'hp maroc');
  const t = biz.totalsBySupplier(receipts);
  const dis = t.get('disway');
  assert.deepEqual([dis.receipts, dis.units, dis.cost], [2, 17, 38000]);
  assert.equal(dis.name, 'disway', 'the latest spelling');
  assert.equal(t.get('derb ghallef').costKnown, false, 'no unit cost typed = cost unknown, not 0');
});

test('suppliers: saved cards + names only on receipts; costs hidden from staff who may not see them', async () => {
  const owner = await biz.listSuppliers('admin');
  assert.equal(owner.items.length, 2);
  const dis = owner.items.find((s) => s.nameKey === 'disway');
  assert.ok(dis.saved && dis.city === 'Casablanca');
  assert.deepEqual([dis.receipts, dis.units, dis.spent], [2, 17, 38000]);
  const derb = owner.items.find((s) => s.nameKey === 'derb ghallef');
  assert.equal(derb.saved, false);
  assert.equal(derb.spent, null);
  assert.deepEqual(owner.summary, { suppliers: 2, unsaved: 1, receipts: 3, spent: 38000 });
  const support = await biz.listSuppliers('support');
  assert.ok(support.items.every((s) => !('spent' in s)) && !('spent' in support.summary), 'no purchase costs');
});

test('one supplier: its deliveries and the products bought, by quantity', async () => {
  const r = await biz.supplierDetail('DISWAY', 'admin');
  assert.equal(r.receipts.length, 2);
  assert.deepEqual(r.products.map((p) => [p.name, p.qty, p.lastCost]), [['HP 440', 12, 4000], ['Mouse', 5, undefined]]);
  const hidden = await biz.supplierDetail('disway', 'support');
  assert.ok(hidden.receipts.every((x) => !('cost' in x)) && hidden.products.every((p) => p.lastCost === undefined));
  await assert.rejects(biz.supplierDetail('nobody', 'admin'), /not found/);
});

test('cards: a name is required and unique; a rename follows on the past deliveries', async () => {
  await assert.rejects(biz.createSupplier({ name: '  ' }), /name/);
  await assert.rejects(biz.createSupplier({ name: 'DISWAY ' }), /already exists/);
  const doc = { _id: 's1', name: 'Disway', nameKey: 'disway', set(v) { Object.assign(this, v); }, save: async () => {}, toObject() { return this; } };
  Supplier.findById = async () => doc;
  await biz.updateSupplier('64a000000000000000000001', { name: 'Disway  Maroc' });
  assert.deepEqual(renamed, { matched: ['r1', 'r2'], to: 'Disway Maroc' });
  assert.equal(doc.nameKey, 'disway maroc');
});

test('business customers: sorted by what they bought, with their price tier', async () => {
  User.find = () => chain([
    { _id: 'u1', name: 'A', email: 'a@x.ma', customerType: 'business', business: { companyName: 'Small Co' }, wholesale: { status: 'approved', tierId: 'pro' }, createdAt: d('01-01') },
    { _id: 'u2', name: 'B', email: 'b@x.invalid', customerType: 'wholesale', business: { companyName: 'Big Co' }, wholesale: { status: 'pending' }, createdAt: d('01-01') },
  ]);
  Order.aggregate = async () => [
    { _id: 'u1', orders: 1, bought: 1000, open: 0, wholesaleOrders: 1, last: d('03-01') },
    { _id: 'u2', orders: 4, bought: 50000, open: 2, wholesaleOrders: 4, last: d('11-01') },
  ];
  Settings.getSettings = async () => ({ wholesaleTiers: [{ id: 'pro', name: 'Pro', discountPercent: 8 }] });
  const r = await biz.businessCustomers();
  assert.deepEqual(r.items.map((c) => c.company), ['Big Co', 'Small Co']);
  assert.deepEqual(r.items[1].tier, { name: 'Pro', discountPercent: 8 });
  assert.equal(r.items[0].email, '', 'placeholder addresses hidden');
  assert.deepEqual(r.summary, { accounts: 2, approved: 1, pending: 1, bought: 51000, openOrders: 2 });
});

test('wired: routes and permissions, staff log, sidebar, page, texts in 3 languages', () => {
  const routes = fs.readFileSync(path.join(ROOT, 'backend/src/routes/customer.routes.ts'), 'utf8');
  assert.match(routes, /router\.get\('\/admin\/business\/customers', requireAuth, requirePermission\('customers:read'\)/);
  for (const m of ['get', 'post', 'patch', 'delete']) assert.match(routes, new RegExp(`router\\.${m}\\('/admin/business/supplier[^']*', requireAuth, requirePermission\\('inventory:write'\\)`), m);
  const { describeStaffAction } = require(dist('utils/staffActions'));
  assert.equal(describeStaffAction('POST', 'admin/business/suppliers')?.action, 'Added a supplier');
  const fe = (p) => fs.readFileSync(path.join(ROOT, 'frontend/src', p), 'utf8');
  assert.ok(fe('components/layout/AdminSidebar.tsx').includes("to: '/admin/business', label: 'nav.business'"));
  assert.ok(fe('lib/permissions.ts').includes("'/admin/business': 'customers:read'"));
  assert.ok(fe('app/router.tsx').includes('<Route path="business" element={<S><AdminBusiness /></S>} />'));
  const texts = require('fs').readFileSync(path.join(ROOT, 'frontend/src/i18n/adminText/business.ts'), 'utf8');
  const keys = (lang) => [...texts.slice(texts.indexOf(`export const ${lang}`)).split(/\nexport const /)[0].matchAll(/\n {2}'(biz\.[^']+)':/g)].map((m) => m[1]).sort();
  assert.deepEqual(keys('fr'), keys('en'));
  assert.deepEqual(keys('ar'), keys('en'));
});
