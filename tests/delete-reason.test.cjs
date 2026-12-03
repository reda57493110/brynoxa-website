// Deleting an order, a customer or a product needs a reason, kept in Team history with what was
// deleted. Deleting an order asks, per product, what happens to its stock: fine → back in stock,
// has an issue → defective in Inventory, did not come back → nothing. Goods still in the shop can
// only be fine or defective; products already returned are not counted twice.
const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { ROOT, dist, setTestEnv } = require('./_helpers.cjs');
setTestEnv();

const ledger = require(dist('services/inventoryLedger.service'));
const { Product } = require(dist('models/Product'));
const { User } = require(dist('models/User'));
const { StaffAction } = require(dist('models/StaffAction'));
const stock = require(dist('services/orderStock.service'));
const { deleteReason } = require(dist('utils/deleteReason'));

let moves;
let soldDown;
beforeEach(() => {
  moves = [];
  soldDown = [];
  ledger.withTransaction = async (fn) => fn(undefined);
  ledger.moveStock = async (input) => {
    moves.push({ product: String(input.product), qty: input.qty, from: input.from, to: input.to, serials: input.serials });
    return { duplicate: false };
  };
  Product.findById = () => ({ select: () => ({ session: () => ({ lean: async () => ({ costPrice: 3000 }) }) }) });
  Product.updateOne = async (f, u) => soldDown.push([String(f._id), u.$inc.soldCount]);
});

const P1 = '64a000000000000000000001';
const P2 = '64a000000000000000000002';
const order = (over = {}) => ({
  _id: 'o1',
  orderNumber: 'BRX-1',
  inventoryLedger: true,
  stockReserved: true,
  stockDispatched: true,
  items: [
    { product: P1, name: 'Laptop', qty: 2, returnedQty: 0, serials: ['A', 'B'] },
    { product: P2, name: 'Mouse', qty: 3, returnedQty: 1 },
  ],
  ...over,
});

test('a reason is required (a few words)', () => {
  assert.throws(() => deleteReason(''), /Write why/);
  assert.throws(() => deleteReason('  ok '), /Write why/);
  assert.equal(deleteReason('  test   order '), 'test order');
});

test('order that left the shop: fine → back in stock, issue → defective, lost → nothing; returns not counted twice', async () => {
  const lines = await stock.settleDeletedOrderStock(order(), { [P1]: 'fine', [P2]: 'issue' }, 'test order', 'staff1');
  assert.deepEqual(moves, [
    { product: P1, qty: 2, from: 'external', to: 'available', serials: ['A', 'B'] },
    { product: P2, qty: 2, from: 'external', to: 'defective', serials: undefined },
  ]);
  assert.deepEqual(soldDown, [[P1, -2], [P2, -2]]);
  assert.match(lines.join(' | '), /Laptop ×2: back in stock \| Mouse ×2: defective/);
  moves = [];
  const lost = await stock.settleDeletedOrderStock(order(), { [P1]: 'lost', [P2]: 'lost' }, 'customer kept it');
  assert.deepEqual(moves, [], 'nothing comes back');
  assert.match(lost[0], /did not come back/);
});

test('goods still in the shop: fine → available, issue (or "lost") → defective; no stock taken → nothing', async () => {
  await stock.settleDeletedOrderStock(order({ stockDispatched: false }), { [P1]: 'lost', [P2]: 'fine' }, 'duplicate');
  assert.deepEqual(moves.map((m) => [m.qty, m.from, m.to]), [[2, 'reserved', 'defective'], [3, 'reserved', 'available']]);
  moves = [];
  assert.deepEqual(await stock.settleDeletedOrderStock(order({ stockDispatched: false, stockReserved: false }), {}, 'never confirmed'), []);
  assert.deepEqual(moves, []);
  assert.equal(stock.deleteStockState({ stockDispatched: true }), 'out');
  assert.equal(stock.deleteStockState({ stockReserved: true }), 'shop');
});

test('deleting an order or a customer without a reason changes nothing', async () => {
  const orders = require(dist('services/order.service'));
  await assert.rejects(orders.deleteOrder('64a0000000000000000000aa', { isOwner: true }), /Write why/);
  const admin = require(dist('services/admin.service'));
  let looked = false;
  User.findOne = async () => {
    looked = true;
    return null;
  };
  await assert.rejects(admin.deleteCustomer('64a0000000000000000000aa', ''), /Write why/);
  assert.equal(looked, false, 'refused before anything is read or deleted');
});

test('the history line keeps why and what was deleted', async () => {
  const { trackStaffRequest } = require(dist('services/staffActivity.service'));
  let saved;
  StaffAction.create = async (doc) => {
    saved = doc;
  };
  const req = { method: 'DELETE', url: '/api/v1/admin/orders/64a0000000000000000000aa', __staffNote: { reason: 'test order', detail: 'Order #BRX-1 — 2000 DH' } };
  const res = Object.assign(new EventEmitter(), { statusCode: 200, writableFinished: true });
  trackStaffRequest(req, res, { id: '64a0000000000000000000bb', role: 'admin' });
  res.emit('finish');
  await new Promise((r) => setImmediate(r));
  assert.equal(saved.action, 'Deleted an order');
  assert.equal(saved.reason, 'test order');
  assert.equal(saved.detail, 'Order #BRX-1 — 2000 DH');
});

test('wired on both server paths and in every delete window', () => {
  const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  const commerce = read('backend/src/routes/commerce.routes.ts');
  assert.match(commerce, /requirePermission\('orders:write'\),\s*validate\(deleteWithReasonSchema\),\s*order\.deleteOrder/);
  assert.match(commerce, /requirePermission\('customers:write'\),\s*validate\(deleteWithReasonSchema\),\s*misc\.deleteCustomer/);
  assert.match(read('backend/src/routes/catalog.routes.ts'), /requirePermission\('products:delete'\),\s*validate\(deleteWithReasonSchema\),\s*catalog\.deleteProduct/);
  const fn = read('api/v1/admin.js');
  assert.ok(fn.includes("const done = await orderService.deleteOrder(match[1], { isOwner: user.role === 'admin', reason: body.reason, stock: body.stock, by: String(user._id) });"));
  assert.ok(fn.includes("const { reason } = validated('deleteWithReasonSchema', await readJsonBody(req));"));
  for (const p of ['Orders', 'OrderDetail']) assert.ok(read(`frontend/src/pages/admin/${p}.tsx`).includes('<DeleteOrderDialog'), p);
  for (const p of ['CustomerProfile', 'Products', 'InventoryProduct']) assert.ok(read(`frontend/src/pages/admin/${p}.tsx`).includes('<DeleteWithReason'), p);
  assert.ok(read('frontend/src/pages/admin/TeamHistory.tsx').includes("tr('hist.reason')"));
});

test('a deleted order is kept as a copy in the history line: customer, products, prices, stock', async () => {
  const { Order } = require(dist('models/Order'));
  const { DepositProof } = require(dist('models/DepositProof'));
  const { DepositReceipt } = require(dist('models/DepositReceipt'));
  const { Notification } = require(dist('models/Notification'));
  const svc = require(dist('services/order.service'));
  const current = {
    _id: '64b000000000000000000009',
    orderNumber: 'BRX-9',
    orderStatus: 'shipped',
    createdAt: new Date('2026-11-20'),
    stockReserved: true,
    stockDispatched: true,
    inventoryLedger: true,
    refunds: [],
    shippingAddress: { fullName: 'Hamza Tazi', phone: '0644556677', city: 'Casablanca', line1: '12 Rue Ibn Sina' },
    items: [{ product: P1, name: 'Laptop', qty: 1, price: 9000, returnedQty: 0 }],
    pricing: { subtotal: 9000, discount: 0, shipping: 0, total: 9000 },
  };
  Order.findById = async () => current;
  Order.deleteOne = async () => ({});
  DepositProof.deleteMany = async () => ({});
  DepositReceipt.deleteMany = async () => ({});
  Notification.deleteMany = async () => ({});
  const done = await svc.deleteOrder(current._id, { isOwner: true, reason: 'test order', stock: { [P1]: 'issue' } });
  assert.equal(done.reason, 'test order');
  assert.equal(done.snapshot.type, 'order');
  assert.equal(done.snapshot.orderNumber, 'BRX-9');
  assert.deepEqual(done.snapshot.customer, { name: 'Hamza Tazi', phone: '0644556677', city: 'Casablanca', address: '12 Rue Ibn Sina' });
  assert.deepEqual(done.snapshot.items, [{ name: 'Laptop', qty: 1, price: 9000, returnedQty: 0 }]);
  assert.equal(done.snapshot.pricing.total, 9000);
  assert.deepEqual(done.snapshot.stock, ['Laptop ×1: defective (has an issue)']);
  // saved with the line, and shown in Team history
  const model = fs.readFileSync(path.join(ROOT, 'backend/src/models/StaffAction.ts'), 'utf8');
  assert.ok(model.includes('snapshot: { type: Schema.Types.Mixed },'));
  assert.ok(fs.readFileSync(path.join(ROOT, 'frontend/src/pages/admin/TeamHistory.tsx'), 'utf8').includes('<DeletedSnapshot snapshot={f.snapshot} />'));
});
