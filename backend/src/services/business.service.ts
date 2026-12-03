import mongoose from 'mongoose';
import { User } from '../models/User';
import { Order } from '../models/Order';
import { getSettings } from '../models/Settings';
import { SupplierReceipt } from '../models/Inventory';
import { Supplier, supplierKey } from '../models/Supplier';
import { ApiError } from '../utils/ApiError';
import { canSeeCosts } from '../utils/hideCosts';
import { deliveredExpr } from '../utils/orderStatus';
import { roundMoney } from '../utils/deposit';

/**
 * Admin → Business: the two kinds of companies the shop works with.
 * - Business customers: companies that buy from the shop (wholesale / business accounts), with
 *   what they bought, how many orders, the last one, their price tier.
 * - Suppliers: companies the shop buys from. A card per supplier (contact, ICE, what they sell,
 *   payment terms) and what was bought from them, added up from the stock receipts (Inventory →
 *   Receive) by name. Purchase costs only for staff who may see costs.
 */

/* ---------------- Business customers ---------------- */

const OPEN = ['pending', 'no_answer', 'confirmed', 'shipped', 'rescheduled', 'delivery_failed'];

export async function businessCustomers() {
  const users = await User.find({
    role: 'customer',
    $or: [{ customerType: { $in: ['wholesale', 'business'] } }, { 'wholesale.status': { $in: ['pending', 'approved'] } }],
  })
    .select('name email phone customerType business wholesale createdAt')
    .limit(1000)
    .lean();
  const ids = users.map((u) => u._id);
  const [stats, settings] = await Promise.all([
    ids.length
      ? Order.aggregate<{ _id: mongoose.Types.ObjectId; orders: number; bought: number; open: number; wholesaleOrders: number; last: Date }>([
          { $match: { user: { $in: ids } } },
          {
            $group: {
              _id: '$user',
              orders: { $sum: { $cond: [{ $eq: ['$orderStatus', 'cancelled'] }, 0, 1] } },
              bought: { $sum: { $cond: [deliveredExpr, '$pricing.total', 0] } },
              open: { $sum: { $cond: [{ $in: ['$orderStatus', OPEN] }, 1, 0] } },
              wholesaleOrders: { $sum: { $cond: [{ $eq: ['$channel', 'wholesale'] }, 1, 0] } },
              last: { $max: '$createdAt' },
            },
          },
        ])
      : Promise.resolve([]),
    getSettings(),
  ]);
  const byUser = new Map(stats.map((s) => [String(s._id), s]));
  const tiers = new Map((settings.wholesaleTiers || []).map((t) => [t.id, t]));
  const items = users
    .map((u) => {
      const s = byUser.get(String(u._id));
      const tier = u.wholesale?.tierId ? tiers.get(u.wholesale.tierId) : undefined;
      return {
        _id: String(u._id),
        company: u.business?.companyName || '',
        name: u.name,
        email: /\.invalid$/i.test(u.email || '') ? '' : u.email,
        phone: u.business?.phone || u.phone || '',
        taxId: u.business?.taxId || '',
        type: u.customerType,
        status: u.wholesale?.status || 'none',
        tier: tier ? { name: tier.name, discountPercent: tier.discountPercent } : null,
        paymentTerms: u.wholesale?.paymentTerms || '',
        address: u.business?.address || '',
        contactName: u.business?.contactName || '',
        // The application, while it waits for the owner
        requestedType: u.wholesale?.requestedType || null,
        applicationMessage: u.wholesale?.applicationMessage || '',
        requestedAt: u.wholesale?.requestedAt || null,
        orders: s?.orders ?? 0,
        open: s?.open ?? 0,
        wholesaleOrders: s?.wholesaleOrders ?? 0,
        bought: roundMoney(s?.bought ?? 0),
        lastOrderAt: s?.last ?? null,
        since: u.createdAt,
      };
    })
    .sort((a, b) => b.bought - a.bought || (b.lastOrderAt ? +new Date(b.lastOrderAt) : 0) - (a.lastOrderAt ? +new Date(a.lastOrderAt) : 0));
  return {
    tiers: (settings.wholesaleTiers || []).map((t) => ({ id: t.id, name: t.name, discountPercent: t.discountPercent })),
    summary: {
      accounts: items.length,
      approved: items.filter((c) => c.status === 'approved').length,
      pending: items.filter((c) => c.status === 'pending').length,
      bought: roundMoney(items.reduce((a, c) => a + c.bought, 0)),
      openOrders: items.reduce((a, c) => a + c.open, 0),
    },
    items,
  };
}

/* ---------------- Suppliers ---------------- */

type ReceiptLean = {
  _id: unknown;
  supplier: string;
  reference?: string;
  receivedAt: Date;
  lines: { product?: unknown; name?: string; sku?: string; qty: number; unitCost?: number }[];
};

/** Totals per supplier name (in JS: a small shop has few receipts; names compared as supplierKey) */
export function totalsBySupplier(receipts: ReceiptLean[]) {
  const out = new Map<string, { name: string; receipts: number; units: number; cost: number; costKnown: boolean; first: Date; last: Date }>();
  for (const r of receipts) {
    const key = supplierKey(r.supplier);
    if (!key) continue;
    const t = out.get(key) ?? { name: r.supplier.trim(), receipts: 0, units: 0, cost: 0, costKnown: false, first: r.receivedAt, last: r.receivedAt };
    t.receipts += 1;
    for (const l of r.lines || []) {
      t.units += l.qty || 0;
      if (typeof l.unitCost === 'number') {
        t.cost += (l.qty || 0) * l.unitCost;
        t.costKnown = true;
      }
    }
    if (r.receivedAt < t.first) t.first = r.receivedAt;
    if (r.receivedAt > t.last) {
      t.last = r.receivedAt;
      t.name = r.supplier.trim(); // the latest spelling
    }
    out.set(key, t);
  }
  return out;
}

const CARD_FIELDS = ['name', 'contactName', 'phone', 'email', 'ice', 'city', 'address', 'sells', 'paymentTerms', 'notes', 'isActive'] as const;
type SupplierInput = Partial<Record<(typeof CARD_FIELDS)[number], string | boolean>>;

/** Every supplier: saved cards, and names found only on receipts (to save as a card) */
export async function listSuppliers(role?: string) {
  const [cards, receipts] = await Promise.all([
    Supplier.find({}).sort({ name: 1 }).lean(),
    SupplierReceipt.find({}).select('supplier receivedAt lines.qty lines.unitCost').sort({ receivedAt: -1 }).limit(5000).lean() as unknown as Promise<ReceiptLean[]>,
  ]);
  const totals = totalsBySupplier(receipts);
  const costs = canSeeCosts(role);
  const row = (key: string) => {
    const t = totals.get(key);
    return {
      receipts: t?.receipts ?? 0,
      units: t?.units ?? 0,
      ...(costs ? { spent: t?.costKnown ? roundMoney(t.cost) : null } : {}),
      firstAt: t?.first ?? null,
      lastAt: t?.last ?? null,
    };
  };
  const saved = cards.map((c) => ({ ...c, _id: String(c._id), saved: true, ...row(c.nameKey) }));
  const known = new Set(cards.map((c) => c.nameKey));
  const fromReceipts = [...totals.entries()]
    .filter(([key]) => !known.has(key))
    .map(([key, t]) => ({ _id: '', name: t.name, nameKey: key, isActive: true, saved: false, ...row(key) }));
  const items = [...saved, ...fromReceipts].sort((a, b) => (b.lastAt ? +new Date(b.lastAt) : 0) - (a.lastAt ? +new Date(a.lastAt) : 0) || a.name.localeCompare(b.name));
  return {
    summary: {
      suppliers: items.length,
      unsaved: fromReceipts.length,
      receipts: receipts.length,
      ...(costs ? { spent: roundMoney(items.reduce((a, s) => a + ((s as { spent?: number | null }).spent || 0), 0)) } : {}),
    },
    items,
  };
}

/** One supplier (by its name key): the card, its receipts and the products bought from it */
export async function supplierDetail(key: string, role?: string): Promise<Record<string, unknown>> {
  const nameKey = supplierKey(key);
  if (!nameKey) throw new ApiError(404, 'Supplier not found');
  const card = (await Supplier.findOne({ nameKey }).lean()) as (Record<string, unknown> & { _id: unknown; name: string }) | null;
  // Receipts whose typed name gives this key (any case / spaces)
  const rx = new RegExp(`^\\s*${nameKey.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')}\\s*$`, 'i');
  const receipts = (await SupplierReceipt.find({ supplier: rx }).select('supplier reference receivedAt lines').sort({ receivedAt: -1 }).limit(500).lean()) as unknown as ReceiptLean[];
  if (!card && !receipts.length) throw new ApiError(404, 'Supplier not found');
  const costs = canSeeCosts(role);
  const products = new Map<string, { product: string; name: string; sku: string; qty: number; lastCost?: number; lastAt: Date }>();
  // Oldest first, so "last cost" is the latest price paid
  for (const r of [...receipts].sort((a, b) => +new Date(a.receivedAt) - +new Date(b.receivedAt))) {
    for (const l of r.lines || []) {
      const id = String(l.product || l.sku || l.name);
      const p = products.get(id) ?? { product: String(l.product || ''), name: l.name || '', sku: l.sku || '', qty: 0, lastAt: r.receivedAt };
      p.qty += l.qty || 0;
      if (typeof l.unitCost === 'number') p.lastCost = l.unitCost;
      p.lastAt = r.receivedAt;
      products.set(id, p);
    }
  }
  const totals = totalsBySupplier(receipts).get(nameKey);
  return {
    card: card ? { ...card, _id: String(card._id) } : null,
    name: card?.name || totals?.name || key,
    nameKey,
    totals: {
      receipts: receipts.length,
      units: totals?.units ?? 0,
      ...(costs ? { spent: totals?.costKnown ? roundMoney(totals.cost) : null } : {}),
      firstAt: totals?.first ?? null,
      lastAt: totals?.last ?? null,
    },
    receipts: receipts.map((r) => ({
      _id: String(r._id),
      reference: r.reference || '',
      receivedAt: r.receivedAt,
      lines: r.lines.length,
      units: r.lines.reduce((a, l) => a + (l.qty || 0), 0),
      ...(costs ? { cost: r.lines.some((l) => typeof l.unitCost === 'number') ? roundMoney(r.lines.reduce((a, l) => a + (l.qty || 0) * (l.unitCost || 0), 0)) : null } : {}),
    })),
    products: [...products.values()]
      .sort((a, b) => b.qty - a.qty)
      .map((p) => (costs ? p : { ...p, lastCost: undefined })),
  };
}

function cleanCard(input: SupplierInput) {
  const out: Record<string, string | boolean> = {};
  for (const f of CARD_FIELDS) {
    if (input[f] === undefined) continue;
    out[f] = f === 'isActive' ? Boolean(input[f]) : String(input[f] ?? '').trim();
  }
  return out;
}

export async function createSupplier(input: SupplierInput) {
  const data = cleanCard(input);
  const nameKey = supplierKey(String(data.name || ''));
  if (!nameKey) throw new ApiError(400, 'Write the supplier’s name');
  if (await Supplier.exists({ nameKey })) throw new ApiError(409, 'A supplier with this name already exists');
  const doc = await Supplier.create({ ...data, name: String(data.name).trim().replace(/\s+/g, ' '), nameKey });
  return doc.toObject();
}

/** Edits a card. A new name also renames it on its past receipts, so the history follows. */
export async function updateSupplier(id: string, input: SupplierInput) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Supplier not found');
  const doc = await Supplier.findById(id);
  if (!doc) throw new ApiError(404, 'Supplier not found');
  const data = cleanCard(input);
  if (data.name !== undefined) {
    const name = String(data.name).trim().replace(/\s+/g, ' ');
    const nameKey = supplierKey(name);
    if (!nameKey) throw new ApiError(400, 'Write the supplier’s name');
    if (nameKey !== doc.nameKey) {
      if (await Supplier.exists({ nameKey, _id: { $ne: doc._id } })) throw new ApiError(409, 'A supplier with this name already exists');
      const old = doc.nameKey.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
      await SupplierReceipt.updateMany({ supplier: new RegExp(`^\\s*${old}\\s*$`, 'i') }, { $set: { supplier: name } });
      doc.nameKey = nameKey;
    }
    data.name = name;
  }
  doc.set(data);
  await doc.save();
  return doc.toObject();
}

/** Removes the card only: the stock receipts (and their history) stay */
export async function deleteSupplier(id: string) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(404, 'Supplier not found');
  const r = await Supplier.deleteOne({ _id: id });
  if (!r.deletedCount) throw new ApiError(404, 'Supplier not found');
  return { deleted: true };
}

