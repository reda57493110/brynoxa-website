import type { ClientSession } from 'mongoose';
import type { Order } from '../models/Order';
import { Product } from '../models/Product';
import { InventoryUnit } from '../models/Inventory';
import { moveStock, withTransaction } from './inventoryLedger.service';

type OrderDoc = InstanceType<typeof Order>;

/**
 * Order ↔ inventory. Confirm: available → reserved (all lines in one transaction, so a multi-line
 * order never half-reserves). Ship: reserved → out of the store. Cancel before shipping: reserved →
 * available. Every step has an idempotency key per order line, so repeats are ignored.
 */

async function pickSerials(productId: unknown, qty: number, session?: ClientSession) {
  const units = await InventoryUnit.find({ product: productId, status: 'available' })
    .sort({ createdAt: 1 })
    .limit(qty)
    .select('serial')
    .session(session ?? null)
    .lean();
  // Only assign serials when every unit of the line can be identified
  return units.length === qty ? units.map((u) => u.serial) : undefined;
}

export async function reserveOrderStock(order: OrderDoc, by?: string) {
  await withTransaction(async (session) => {
    for (const item of order.items) {
      const product = await Product.findById(item.product).select('serialTracking').session(session ?? null).lean();
      const serials = product?.serialTracking ? await pickSerials(item.product, item.qty, session) : undefined;
      const res = await moveStock(
        {
          product: item.product,
          qty: item.qty,
          from: 'available',
          to: 'reserved',
          type: 'order-reservation',
          reason: `Order #${order.orderNumber} confirmed`,
          serials,
          order: order._id,
          orderNumber: order.orderNumber,
          by,
          idempotencyKey: `order:${order._id}:reserve:${item.product}`,
        },
        session
      );
      if (!res.duplicate) {
        await Product.updateOne({ _id: item.product }, { $inc: { soldCount: item.qty } }, { session });
        if (serials) item.serials = serials;
      }
    }
  });
  order.markModified('items');
  order.inventoryLedger = true;
}

export async function releaseOrderStock(order: OrderDoc, reason: string, by?: string) {
  if (order.stockDispatched) return; // goods already left the store
  await withTransaction(async (session) => {
    for (const item of order.items) {
      let res;
      if (order.inventoryLedger) {
        res = await moveStock(
          {
            product: item.product,
            qty: item.qty,
            from: 'reserved',
            to: 'available',
            type: 'reservation-release',
            reason: `Order #${order.orderNumber}: ${reason}`,
            serials: item.serials?.length === item.qty ? item.serials : undefined,
            order: order._id,
            orderNumber: order.orderNumber,
            by,
            idempotencyKey: `order:${order._id}:release:${item.product}`,
          },
          session
        );
      } else {
        // Confirmed before the ledger existed: stock was taken directly, so put it back the same way
        const product = await Product.findById(item.product).select('+costPrice').session(session ?? null).lean();
        res = await moveStock(
          {
            product: item.product,
            qty: item.qty,
            from: 'external',
            to: 'available',
            type: 'reservation-release',
            reason: `Order #${order.orderNumber}: ${reason}`,
            unitCost: typeof product?.costPrice === 'number' ? product.costPrice : undefined,
            order: order._id,
            orderNumber: order.orderNumber,
            by,
            idempotencyKey: `order:${order._id}:release:${item.product}`,
          },
          session
        );
      }
      if (!res.duplicate) {
        await Product.updateOne({ _id: item.product, soldCount: { $gte: item.qty } }, { $inc: { soldCount: -item.qty } }, { session });
      }
    }
  });
}

export async function dispatchOrderStock(order: OrderDoc, by?: string) {
  if (order.stockDispatched) return;
  if (order.inventoryLedger) {
    await withTransaction(async (session) => {
      for (const item of order.items) {
        await moveStock(
          {
            product: item.product,
            qty: item.qty,
            from: 'reserved',
            to: 'external',
            type: 'order-dispatch',
            reason: `Order #${order.orderNumber} shipped`,
            serials: item.serials?.length === item.qty ? item.serials : undefined,
            order: order._id,
            orderNumber: order.orderNumber,
            by,
            idempotencyKey: `order:${order._id}:dispatch:${item.product}`,
          },
          session
        );
      }
    });
  }
  order.stockDispatched = true;
}

/**
 * Deleting an order: what happens to each product's stock, chosen by the person deleting it.
 * - `fine`: the product is fine → back in stock (available), as if nothing happened (a test order…)
 * - `issue`: it has a problem → counted in Inventory as defective
 * - `lost`: it did not come back (the customer kept it, lost by the courier…) → nothing moves
 * Goods still in the shop (reserved) can only be fine or have an issue. No stock taken yet
 * (order never confirmed) → nothing to do. Returns one line per product for the history.
 */
export type DeletedStockOutcome = 'fine' | 'issue' | 'lost';

export function deleteStockState(order: { stockReserved?: boolean; stockDispatched?: boolean }) {
  if (order.stockDispatched) return 'out' as const; // left the shop
  if (order.stockReserved) return 'shop' as const; // put aside in the shop
  return 'none' as const; // never taken from stock
}

export async function settleDeletedOrderStock(order: OrderDoc, outcomes: Record<string, DeletedStockOutcome | undefined>, reason: string, by?: string) {
  const state = deleteStockState(order);
  const lines: string[] = [];
  if (state === 'none') return lines;
  await withTransaction(async (session) => {
    for (const item of order.items) {
      const pid = String(item.product);
      // Units already brought back through a return are not counted again
      const qty = state === 'out' ? item.qty - (item.returnedQty || 0) : item.qty;
      if (qty <= 0) continue;
      let outcome: DeletedStockOutcome = outcomes[pid] ?? 'fine';
      if (state === 'shop' && outcome === 'lost') outcome = 'issue'; // still in the shop: it cannot be gone
      if (outcome === 'lost') {
        lines.push(`${item.name} ×${qty}: did not come back`);
        continue;
      }
      const to = outcome === 'fine' ? 'available' : 'defective';
      const from = state === 'out' || !order.inventoryLedger ? 'external' : 'reserved';
      const product = from === 'external' ? await Product.findById(item.product).select('+costPrice').session(session ?? null).lean() : null;
      const res = await moveStock(
        {
          product: item.product,
          qty,
          from,
          to,
          type: from === 'external' ? 'customer-return' : outcome === 'fine' ? 'reservation-release' : 'condition-change',
          reason: `Order #${order.orderNumber} deleted (${outcome === 'fine' ? 'product fine' : 'product has an issue'}): ${reason}`,
          serials: qty === item.qty && item.serials?.length === item.qty ? item.serials : undefined,
          unitCost: from === 'external' && typeof product?.costPrice === 'number' ? product.costPrice : undefined,
          order: order._id,
          orderNumber: order.orderNumber,
          by,
          idempotencyKey: `order:${order._id}:deleted:${pid}`,
        },
        session
      );
      if (!res.duplicate) {
        await Product.updateOne({ _id: item.product, soldCount: { $gte: qty } }, { $inc: { soldCount: -qty } }, { session });
      }
      lines.push(`${item.name} ×${qty}: ${outcome === 'fine' ? 'back in stock' : 'defective (has an issue)'}`);
    }
  });
  return lines;
}
