// A guest ordered, then created an account on the same device: the order moves into the account,
// proven by the receipt key the browser kept (never by phone or email alone). Only guest records'
// orders move; staff accounts cannot take orders; both server paths validate the same way.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { ROOT, dist, setTestEnv } = require('./_helpers.cjs');
setTestEnv();

const { Order } = require(dist('models/Order'));
const { User } = require(dist('models/User'));
const orders = require(dist('services/order.service'));
const { claimGuestOrdersSchema } = require(dist('validators/schemas'));

const TOKEN = 'a'.repeat(64);
const ACCOUNT = '64b000000000000000000001';
const GUEST = '64b000000000000000000002';
const OTHER = '64b000000000000000000003';

function person(id, extra) {
  return {
    _id: id, role: 'customer', isGuest: false, phone: '', addresses: [], saved: 0,
    isModified() { return this.saved === 0 && (this.phone !== '' || this.addresses.length > 0); },
    async save() { this.saved++; },
    ...extra,
  };
}
function setup({ owner = GUEST, ownerIsGuest = true, accountRole = 'customer' } = {}) {
  const account = person(ACCOUNT, { role: accountRole });
  const guest = person(GUEST, { isGuest: true, phone: '0612345671', addresses: [{ label: 'Home', fullName: 'Salma', line1: 'Rue 1', city: 'Rabat', phone: '0612345671' }] });
  const other = person(OTHER, { isGuest: ownerIsGuest });
  const order = { orderNumber: 'BRX-1', user: owner, orderStatus: 'pending', timeline: [], saved: 0, async save() { this.saved++; } };
  const queries = [];
  User.findById = async (id) => ({ [ACCOUNT]: account, [GUEST]: guest, [OTHER]: other })[String(id)] ?? null;
  Order.findOne = async (q) => {
    queries.push(q);
    return q.orderNumber === 'BRX-1' && q.receiptTokenHash && q.receiptTokenHash !== TOKEN ? order : null;
  };
  return { account, order, queries };
}

test('a guest order proven by its receipt key moves into the new account, with the guest phone and address', async () => {
  const { account, order, queries } = setup();
  const r = await orders.claimGuestOrders(ACCOUNT, [{ orderNumber: 'BRX-1', receiptToken: TOKEN }]);
  assert.deepEqual(r.claimed, ['BRX-1']);
  assert.equal(String(order.user), ACCOUNT);
  assert.equal(order.saved, 1);
  assert.equal(order.timeline.at(-1).internal, true, 'a staff-only line in the order history');
  assert.notEqual(queries[0].receiptTokenHash, TOKEN, 'looked up by the hash of the key, never the key itself');
  assert.equal(account.phone, '0612345671');
  assert.equal(account.addresses[0].isDefault, true);
});

test('never moves an order of another real account, or with a wrong key', async () => {
  const a = setup({ owner: OTHER, ownerIsGuest: false });
  assert.deepEqual((await orders.claimGuestOrders(ACCOUNT, [{ orderNumber: 'BRX-1', receiptToken: TOKEN }])).claimed, []);
  assert.equal(String(a.order.user), OTHER);
  const b = setup();
  Order.findOne = async () => null; // wrong key: no match
  assert.deepEqual((await orders.claimGuestOrders(ACCOUNT, [{ orderNumber: 'BRX-1', receiptToken: 'b'.repeat(64) }])).claimed, []);
  assert.equal(String(b.order.user), GUEST);
});

test('already in the account: counted, not changed; staff accounts refused', async () => {
  const { order } = setup({ owner: ACCOUNT });
  assert.deepEqual((await orders.claimGuestOrders(ACCOUNT, [{ orderNumber: 'BRX-1', receiptToken: TOKEN }])).claimed, ['BRX-1']);
  assert.equal(order.saved, 0);
  setup({ accountRole: 'orders' });
  await assert.rejects(orders.claimGuestOrders(ACCOUNT, [{ orderNumber: 'BRX-1', receiptToken: TOKEN }]), /Only customer accounts/);
});

test('the request: 1 to 5 receipts with a full-length key; same rules on both server paths', () => {
  const ok = { receipts: [{ orderNumber: 'BRX-20261205-AB12CD', receiptToken: TOKEN }] };
  assert.ok(claimGuestOrdersSchema.safeParse(ok).success);
  assert.equal(claimGuestOrdersSchema.safeParse({ receipts: [] }).success, false);
  assert.equal(claimGuestOrdersSchema.safeParse({ receipts: Array(6).fill(ok.receipts[0]) }).success, false);
  assert.equal(claimGuestOrdersSchema.safeParse({ receipts: [{ orderNumber: 'BRX-1-AAAA', receiptToken: 'short' }] }).success, false);
  const routes = fs.readFileSync(path.join(ROOT, 'backend/src/routes/commerce.routes.ts'), 'utf8');
  assert.ok(routes.includes("router.post('/orders/claim', requireAuth, orderLimiter, validate(claimGuestOrdersSchema), order.claimGuestOrders);"));
  const fn = fs.readFileSync(path.join(ROOT, 'api/v1/orders.js'), 'utf8');
  assert.ok(fn.includes("route === 'claim' && req.method === 'POST'") && fn.includes('parseBody(schemas.claimGuestOrdersSchema'));
  assert.ok(fn.indexOf("route === 'claim'") < fn.indexOf('const parts = route.split'), 'handled before order-number addresses');
});

test('the shop: receipts of this tab are sent after sign-up / sign-in, then forgotten', () => {
  const src = (p) => fs.readFileSync(path.join(ROOT, 'frontend/src', p), 'utf8');
  const hook = src('hooks/useClaimGuestOrders.ts');
  assert.ok(hook.includes("user.role !== 'customer'") && hook.includes('ordersApi\n      .claimGuestOrders(receipts)'));
  assert.ok(hook.includes("forgetGuestReceipts(receipts.map((r) => r.orderNumber))"));
  assert.ok(src('app/layouts/StoreLayout.tsx').includes('useClaimGuestOrders()'));
  const store = src('lib/guestReceipt.ts');
  assert.ok(store.includes('sessionStorage') && store.includes('const MAX = 5'));
  assert.ok(store.includes('(Array.isArray(parsed) ? parsed : [parsed])'), 'a receipt saved before the update still counts');
  for (const l of ['en', 'fr', 'ar']) assert.match(src(`i18n/${l}.ts`), /\n {4}addedToAccount: '/, l);
});
